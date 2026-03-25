// Playwright config for environments where browser binaries can't be downloaded.
// We launch the system-installed Edge (Chromium) instead.
const path = require("path");

const msedgePath = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";

module.exports = {
  testDir: "./tests",
  timeout: 60000,
  expect: { timeout: 5000 },
  webServer: {
    command: "python -m http.server 5501",
    url: "http://127.0.0.1:5501",
    reuseExistingServer: true,
  },
  use: {
    browserName: "chromium",
    launchOptions: {
      executablePath: msedgePath,
    },
  },
};

