/// <reference types="vitest/globals" />

import { fireEvent, render, screen } from "@testing-library/preact";
import { DownloadPage } from "../features/download/DownloadPage";
import { decodeBase64PayloadInWorker, requestDownload } from "../api/client";

vi.mock("../api/client", () => ({
  requestDownload: vi.fn(),
  decodeBase64PayloadInWorker: vi.fn(async (encodedPayload: string) => Uint8Array.from(atob(encodedPayload), (char) => char.codePointAt(0) ?? 0))
}));

describe("Download page", () => {
  it("marks download credentials to discourage password-save prompts", () => {
    const { container } = render(<DownloadPage downloadId="abc123" />);

    const form = container.querySelector("form");
    expect(form).not.toBeNull();
    expect(form?.getAttribute("autocomplete")).toBe("off");
    expect(form?.getAttribute("data-lpignore")).toBe("true");
    expect(form?.getAttribute("data-1p-ignore")).toBe("true");

    const passwordInput = screen.getByLabelText(/password/i);
    expect(passwordInput.getAttribute("autocomplete")).toBe("new-password");
    expect(passwordInput.getAttribute("name")).toBe("download_secret");
    expect(passwordInput.getAttribute("data-lpignore")).toBe("true");
    expect(passwordInput.getAttribute("data-1p-ignore")).toBe("true");

    const decoyUsername = container.querySelector("input[name='username']");
    const decoyPassword = container.querySelector("input[name='password'][type='password']");
    expect(decoyUsername).not.toBeNull();
    expect(decoyPassword).not.toBeNull();
  });

  it("requires a non-empty password before decrypt request", () => {
    render(<DownloadPage downloadId="abc123" />);
    const button = screen.getByRole("button", { name: /decrypt and download/i });
    expect((button as HTMLButtonElement).disabled).toBe(true);

    const input = screen.getByLabelText(/password/i) as HTMLInputElement;
    fireEvent.input(input, { target: { value: "1" } });
    expect((button as HTMLButtonElement).disabled).toBe(false);
  });

  it("shows local invalid password message when decrypt fails", async () => {
    vi.mocked(requestDownload).mockRejectedValueOnce(new Error("Password is incorrect or payload is corrupted."));

    render(<DownloadPage downloadId="abc123" />);
    const input = screen.getByLabelText(/password/i) as HTMLInputElement;
    fireEvent.input(input, { target: { value: "wrong-pass" } });

    const button = screen.getByRole("button", { name: /decrypt and download/i });
    fireEvent.click(button);

    expect(await screen.findByText(/password is incorrect or payload is corrupted/i)).not.toBeNull();
  });

  it("locks UI and shows spinner while download is in progress", () => {
    vi.mocked(requestDownload).mockImplementation(
      () => new Promise(() => undefined)
    );

    render(<DownloadPage downloadId="abc123" />);
    const input = screen.getByLabelText(/password/i) as HTMLInputElement;
    fireEvent.input(input, { target: { value: "12345" } });

    const button = screen.getByRole("button", { name: /decrypt and download/i });
    fireEvent.click(button);

    expect(screen.getByRole("status").textContent ?? "").toMatch(/preparing secure download/i);
    expect((screen.getByLabelText(/password/i) as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: /downloading/i }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("clears incorrect password alert and locks password input after successful retry", async () => {
    vi.mocked(requestDownload)
      .mockRejectedValueOnce(new Error("Password is incorrect or payload is corrupted."))
      .mockResolvedValueOnce({
        download_id: "abc123",
        encoded_payload: "aGVsbG8=",
        content_type: "text/plain",
        file_name: "demo.txt",
        expires_at: "2026-01-01T00:00:00+00:00"
      });

    const createObjectURL = vi.fn(() => "blob:test");
    const revokeObjectURL = vi.fn(() => undefined);
    Object.defineProperty(URL, "createObjectURL", {
      value: createObjectURL,
      writable: true,
      configurable: true
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      value: revokeObjectURL,
      writable: true,
      configurable: true
    });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);

    render(<DownloadPage downloadId="abc123" />);
    const input = screen.getByLabelText(/password/i) as HTMLInputElement;
    fireEvent.input(input, { target: { value: "wrong-pass" } });
    fireEvent.click(screen.getByRole("button", { name: /decrypt and download/i }));

    expect(await screen.findByText(/password is incorrect or payload is corrupted/i)).not.toBeNull();

    fireEvent.input(input, { target: { value: "correct-pass" } });
    fireEvent.click(screen.getByRole("button", { name: /decrypt and download/i }));

    expect(await screen.findByText(/local decrypt successful/i)).not.toBeNull();
    expect(screen.queryByText(/password is incorrect or payload is corrupted/i)).toBeNull();
    expect((screen.getByLabelText(/password/i) as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: /decrypt and download/i }) as HTMLButtonElement).disabled).toBe(true);

    expect(createObjectURL).toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalled();
    expect(decodeBase64PayloadInWorker).toHaveBeenCalled();
    clickSpy.mockRestore();
  });
});
