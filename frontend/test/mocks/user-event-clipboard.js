/**
 * Mock for @testing-library/user-event clipboard module
 * This replaces the problematic clipboard initialization that fails
 * when navigator.clipboard is not available during module load.
 */

const clipboardMock = {
  writeText: () => Promise.resolve(),
  readText: () => Promise.resolve(""),
  write: () => Promise.resolve(),
  read: () => Promise.resolve([]),
};

// Export the same interface as the original module
module.exports = {
  attachClipboardStubToView: () => {},
  detachClipboardStubFromView: () => {},
  resetClipboardStubOnView: () => {},
  createClipboardItem: () => ({}),
  readFromClipboard: () => Promise.resolve([]),
  writeToClipboard: () => Promise.resolve(),
  getClipboard: () => clipboardMock,
};
