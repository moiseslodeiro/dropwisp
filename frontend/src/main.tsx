import { render } from "preact";
import "./index.css";

const appRoot = document.getElementById("app") as HTMLElement;
const downloadRoute = /^\/d\/([A-Za-z0-9_-]+)$/;

const downloadMatch = downloadRoute.exec(window.location.pathname);

if (downloadMatch) {
	void import("./pages/DownloadPage").then(({ DownloadPage }) => {
		render(<DownloadPage downloadId={downloadMatch[1]} />, appRoot);
	});
} else {
	void import("./App").then(({ App }) => {
		render(<App />, appRoot);
	});
}
