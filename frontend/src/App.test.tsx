/// <reference types="vitest/globals" />

import { fireEvent, render, screen } from "@testing-library/preact";
import { App } from "./App";
import { fetchUploadConfig, uploadLocalPoc } from "./api/client";
import { isClientSideEncryptionAvailable } from "./crypto/capabilities";

vi.mock("./api/client", () => ({
  uploadLocalPoc: vi.fn(),
  fetchUploadConfig: vi.fn(),
  API_BASE: ""
}));

vi.mock("./crypto/capabilities", () => ({
  isClientSideEncryptionAvailable: vi.fn(() => true)
}));

beforeEach(() => {
  vi.mocked(isClientSideEncryptionAvailable).mockReturnValue(true);
  vi.mocked(fetchUploadConfig).mockReset();
  vi.mocked(fetchUploadConfig).mockResolvedValue({
    minRetentionMinutes: 1,
    maxRetentionMinutes: 24 * 60,
    maxFileSizeMb: 50
  });
  vi.mocked(uploadLocalPoc).mockReset();
});

describe("Upload form", () => {
  it("marks upload credentials to discourage password-save prompts", () => {
    const { container } = render(<App />);

    const form = container.querySelector("form");
    expect(form).not.toBeNull();
    expect(form?.getAttribute("autocomplete")).toBe("off");
    expect(form?.getAttribute("data-lpignore")).toBe("true");
    expect(form?.getAttribute("data-1p-ignore")).toBe("true");

    const passwordInput = screen.getByLabelText(/^password$/i);
    expect(passwordInput.getAttribute("autocomplete")).toBe("new-password");
    expect(passwordInput.getAttribute("name")).toBe("upload_secret");
    expect(passwordInput.getAttribute("data-lpignore")).toBe("true");
    expect(passwordInput.getAttribute("data-1p-ignore")).toBe("true");

    const decoyUsername = container.querySelector("input[name='username']");
    const decoyPassword = container.querySelector("input[name='password'][type='password']");
    expect(decoyUsername).not.toBeNull();
    expect(decoyPassword).not.toBeNull();
  });

  it("keeps upload button disabled when password has fewer than 8 characters", () => {
    render(<App />);

    const button = screen.getByRole("button", { name: /upload encrypted file/i });
    expect((button as HTMLButtonElement).disabled).toBe(true);

    const fileInput = screen.getByLabelText(/choose file/i) as HTMLInputElement;
    const file = new File(["content"], "demo.txt", { type: "text/plain" });
    fireEvent.change(fileInput, { target: { files: [file] } });

    const passwordInput = screen.getByLabelText(/^password$/i) as HTMLInputElement;
    fireEvent.input(passwordInput, { target: { value: "1234567" } });

    expect((button as HTMLButtonElement).disabled).toBe(true);
  });

  it("shows inline error if submit occurs with password shorter than 8", async () => {
    render(<App />);

    const fileInput = screen.getByLabelText(/choose file/i) as HTMLInputElement;
    const passwordInput = screen.getByLabelText(/^password$/i) as HTMLInputElement;

    fireEvent.input(passwordInput, { target: { value: "1234567" } });

    const file = new File(["content"], "demo.txt", { type: "text/plain" });
    fireEvent.change(fileInput, { target: { files: [file] } });

    const form = screen.getByRole("button", { name: /upload encrypted file/i }).closest("form");
    if (form) {
      fireEvent.submit(form);
    }

    expect(screen.getByRole("alert").textContent ?? "").toMatch(/password must contain at least 8 characters/i);
    expect(uploadLocalPoc).not.toHaveBeenCalled();
  });

  it("locks controls and ignores duplicate submit while upload is in progress", () => {
    let resolveUpload: ((value: { upload_id: string; short_url: string; chunk_strategy: string }) => void) | undefined;
    const pendingUpload = new Promise<{ upload_id: string; short_url: string; chunk_strategy: string }>((resolve) => {
      resolveUpload = resolve;
    });
    vi.mocked(uploadLocalPoc).mockReturnValueOnce(pendingUpload);

    render(<App />);

    const fileInput = screen.getByLabelText(/choose file/i) as HTMLInputElement;
    const passwordInput = screen.getByLabelText(/^password$/i) as HTMLInputElement;
    fireEvent.input(passwordInput, { target: { value: "12345678" } });
    fireEvent.change(fileInput, { target: { files: [new File(["content"], "demo.txt", { type: "text/plain" })] } });

    const button = screen.getByRole("button", { name: /upload encrypted file/i });
    const form = button.closest("form");

    if (form) {
      fireEvent.submit(form);
      fireEvent.submit(form);
    }

    expect(uploadLocalPoc).toHaveBeenCalledTimes(1);
    expect(fileInput.disabled).toBe(true);
    expect(passwordInput.disabled).toBe(true);
    expect(screen.queryByRole("button", { name: /upload encrypted file/i })).toBeNull();
    const deleteAfterDownloadButton = screen.getByRole("button", { name: /delete after download/i });
    expect((deleteAfterDownloadButton as HTMLButtonElement).disabled).toBe(true);
    const statusRegions = screen.getAllByRole("status");
    expect(statusRegions.some((node) => /upload progress/i.test(node.textContent || ""))).toBe(true);

    resolveUpload?.({ upload_id: "id", short_url: "http://localhost:5173/d/id", chunk_strategy: "single-file-local" });
  });

  it("shows delete-after-download option selected by default", () => {
    render(<App />);
    const deleteAfterDownloadButton = screen.getByRole("button", { name: /delete after download/i });
    expect(deleteAfterDownloadButton.className).toContain("border-primary");
  });

  it("sends deleteWhenDownloaded=true when checkbox is checked by default", async () => {
    vi.mocked(uploadLocalPoc).mockResolvedValueOnce({
      upload_id: "id",
      short_url: "http://localhost:5173/d/id",
      chunk_strategy: "encrypted-adaptive-size"
    });

    render(<App />);

    const fileInput = screen.getByLabelText(/choose file/i) as HTMLInputElement;
    const passwordInput = screen.getByLabelText(/^password$/i) as HTMLInputElement;

    fireEvent.change(fileInput, { target: { files: [new File(["content"], "demo.txt", { type: "text/plain" })] } });
    fireEvent.input(passwordInput, { target: { value: "12345678" } });

    const form = screen.getByRole("button", { name: /upload encrypted file/i }).closest("form");
    if (form) {
      fireEvent.submit(form);
    }

    expect(uploadLocalPoc).toHaveBeenCalledWith(
      expect.objectContaining({
        deleteWhenDownloaded: true,
        encryptionMode: "client"
      })
    );
  });

  it("defaults encryption mode to client-side", () => {
    render(<App />);
    const clientModeButton = screen.getByRole("button", { name: /client-side/i });
    const serverModeButton = screen.getByRole("button", { name: /server-side/i });
    expect(clientModeButton.className).toContain("border-primary");
    expect(serverModeButton.className).toContain("border-base-300");
  });

  it("warns and defaults to server-side encryption when client encryption is unavailable", async () => {
    vi.mocked(isClientSideEncryptionAvailable).mockReturnValue(false);
    vi.mocked(uploadLocalPoc).mockResolvedValueOnce({
      upload_id: "id",
      short_url: "http://192.168.31.62:5173/d/id",
      chunk_strategy: "encrypted-adaptive-size"
    });

    render(<App />);

    expect(screen.getByText(/client-side encryption is not available on this device/i)).not.toBeNull();

    const clientModeButton = screen.getByRole("button", { name: /client-side/i }) as HTMLButtonElement;
    const serverModeButton = screen.getByRole("button", { name: /server-side/i });
    expect(clientModeButton.disabled).toBe(true);
    expect(serverModeButton.className).toContain("border-primary");

    const fileInput = screen.getByLabelText(/choose file/i) as HTMLInputElement;
    const passwordInput = screen.getByLabelText(/^password$/i) as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [new File(["content"], "demo.txt", { type: "text/plain" })] } });
    fireEvent.input(passwordInput, { target: { value: "12345678" } });

    const form = screen.getByRole("button", { name: /upload encrypted file/i }).closest("form");
    if (form) fireEvent.submit(form);

    await screen.findByLabelText(/upload url/i);
    expect(uploadLocalPoc).toHaveBeenCalledWith(expect.objectContaining({ encryptionMode: "server" }));
  });

  it("sends encryptionMode=server when server-side mode is selected", async () => {
    vi.mocked(uploadLocalPoc).mockResolvedValueOnce({
      upload_id: "id",
      short_url: "http://localhost:5173/d/id",
      chunk_strategy: "encrypted-adaptive-size"
    });

    render(<App />);

    const fileInput = screen.getByLabelText(/choose file/i) as HTMLInputElement;
    const passwordInput = screen.getByLabelText(/^password$/i) as HTMLInputElement;
    const serverModeButton = screen.getByRole("button", { name: /server-side/i });

    fireEvent.change(fileInput, { target: { files: [new File(["content"], "demo.txt", { type: "text/plain" })] } });
    fireEvent.input(passwordInput, { target: { value: "12345678" } });
    fireEvent.click(serverModeButton);

    const form = screen.getByRole("button", { name: /upload encrypted file/i }).closest("form");
    if (form) fireEvent.submit(form);

    expect(uploadLocalPoc).toHaveBeenCalledWith(
      expect.objectContaining({ encryptionMode: "server" })
    );
  });

  it("shows upload URL with copy action after successful upload", async () => {
    vi.mocked(uploadLocalPoc).mockResolvedValueOnce({
      upload_id: "id",
      short_url: "http://localhost:5173/d/id",
      chunk_strategy: "client-side-e2ee-single"
    });

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true
    });

    render(<App />);

    const fileInput = screen.getByLabelText(/choose file/i) as HTMLInputElement;
    const passwordInput = screen.getByLabelText(/^password$/i) as HTMLInputElement;

    fireEvent.change(fileInput, { target: { files: [new File(["content"], "demo.txt", { type: "text/plain" })] } });
    fireEvent.input(passwordInput, { target: { value: "12345678" } });

    const form = screen.getByRole("button", { name: /upload encrypted file/i }).closest("form");
    if (form) {
      fireEvent.submit(form);
    }

    const urlInput = await screen.findByLabelText(/upload url/i);
    expect((urlInput as HTMLInputElement).value).toBe("http://localhost:5173/d/id");

    fireEvent.click(screen.getByRole("button", { name: /copy url/i }));
    expect(writeText).toHaveBeenCalledWith("http://localhost:5173/d/id");
  });

  it("clears selected file when start new upload is clicked", async () => {
    vi.mocked(uploadLocalPoc).mockResolvedValueOnce({
      upload_id: "id",
      short_url: "http://localhost:5173/d/id",
      chunk_strategy: "client-side-e2ee-single"
    });

    render(<App />);

    const fileInput = screen.getByLabelText(/choose file/i) as HTMLInputElement;
    const passwordInput = screen.getByLabelText(/^password$/i) as HTMLInputElement;

    fireEvent.change(fileInput, { target: { files: [new File(["content"], "demo.txt", { type: "text/plain" })] } });
    fireEvent.input(passwordInput, { target: { value: "12345678" } });

    const form = screen.getByRole("button", { name: /upload encrypted file/i }).closest("form");
    if (form) {
      fireEvent.submit(form);
    }

    await screen.findByLabelText(/upload url/i);
    fireEvent.click(screen.getByRole("button", { name: /start new upload/i }));

    const resetFileInput = screen.getByLabelText(/choose file/i) as HTMLInputElement;
    expect(resetFileInput.files?.length ?? 0).toBe(0);
    expect(screen.queryByLabelText(/upload url/i)).toBeNull();
    expect((screen.getByRole("button", { name: /upload encrypted file/i }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("applies retention and file size limits returned by the backend config endpoint", async () => {
    vi.mocked(fetchUploadConfig).mockResolvedValueOnce({
      minRetentionMinutes: 10,
      maxRetentionMinutes: 1440,
      maxFileSizeMb: 1
    });

    render(<App />);

    await screen.findByText(/Max size 1MB/i);

    const retentionInput = screen.getByLabelText(/retention minutes/i) as HTMLInputElement;
    expect(retentionInput.min).toBe("10");

    fireEvent.input(retentionInput, { target: { value: "5" } });
    expect(screen.getByText(/Retention must be between 10 minutes and 24 hours/i)).not.toBeNull();

    const fileInput = screen.getByLabelText(/choose file/i) as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: {
        files: [new File([new Uint8Array(2 * 1024 * 1024)], "big.bin", { type: "application/octet-stream" })]
      }
    });
    expect(screen.getByText(/File size exceeds 1MB/i)).not.toBeNull();
  });

  it("leaves the form editable after a failed upload and lets the user retry", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/healthz")) {
        return new Response(JSON.stringify({ status: "ok" }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      }
      return new Response("{}", { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    vi.mocked(uploadLocalPoc)
      .mockRejectedValueOnce(new Error("Upload failed due to a network error."))
      .mockResolvedValueOnce({
        upload_id: "id",
        short_url: "http://localhost:5173/d/id",
        chunk_strategy: "client-side-e2ee-single"
      });

    try {
      render(<App />);

      const fileInput = screen.getByLabelText(/choose file/i) as HTMLInputElement;
      const passwordInput = screen.getByLabelText(/^password$/i) as HTMLInputElement;
      fireEvent.change(fileInput, {
        target: { files: [new File(["content"], "demo.txt", { type: "text/plain" })] }
      });
      fireEvent.input(passwordInput, { target: { value: "12345678" } });

      let form = screen.getByRole("button", { name: /upload encrypted file/i }).closest("form");
      fireEvent.submit(form!);

      expect((await screen.findByRole("alert")).textContent ?? "").toMatch(/network error/i);
      expect(screen.queryByRole("button", { name: /start new upload/i })).toBeNull();
      expect(fileInput.disabled).toBe(false);
      expect(passwordInput.disabled).toBe(false);
      expect(passwordInput.value).toBe("12345678");

      const retryButton = screen.getByRole("button", { name: /upload encrypted file/i }) as HTMLButtonElement;
      expect(retryButton.disabled).toBe(false);

      form = retryButton.closest("form");
      fireEvent.submit(form!);

      await screen.findByLabelText(/upload url/i);
      expect(uploadLocalPoc).toHaveBeenCalledTimes(2);
      expect(screen.queryByRole("button", { name: /start new upload/i })).not.toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
