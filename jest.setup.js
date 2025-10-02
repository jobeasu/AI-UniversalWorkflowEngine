// Global test setup
global.console = {
  ...console,
  // Suppress specific log messages during testing
  warn: jest.fn(),
  error: jest.fn()
};

// Set test timeout
jest.setTimeout(10000);

// Clean up after each test
afterEach(async () => {
  // Allow time for async cleanup
  await new Promise(resolve => setTimeout(resolve, 50));
});