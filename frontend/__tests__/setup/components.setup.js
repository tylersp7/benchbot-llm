/**
 * Component Test Setup
 *
 * Configuration for React component testing with jsdom environment
 */

import "@testing-library/jest-dom";

// Set test environment for components
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "ERROR";

// Mock Next.js router
jest.mock("next/router", () => ({
  useRouter: () => ({
    route: "/",
    pathname: "/",
    query: {},
    asPath: "/",
    push: jest.fn(),
    replace: jest.fn(),
    reload: jest.fn(),
    back: jest.fn(),
    prefetch: jest.fn(),
    beforePopState: jest.fn(),
    events: {
      on: jest.fn(),
      off: jest.fn(),
      emit: jest.fn(),
    },
  }),
  withRouter: Component => Component,
}));

// Mock Next.js Image component
jest.mock("next/image", () => {
  const MockedImage = ({ src, alt, ...props }) => {
    return <img src={src} alt={alt} {...props} />;
  };
  MockedImage.displayName = "MockedNextImage";
  return MockedImage;
});

// Mock Next.js Head component
jest.mock("next/head", () => {
  const MockedHead = ({ children }) => {
    return <>{children}</>;
  };
  MockedHead.displayName = "MockedNextHead";
  return MockedHead;
});

// Mock file reading capabilities
global.FileReader = class FileReader {
  constructor() {
    this.readyState = 0;
    this.result = null;
    this.error = null;
    this.onload = null;
    this.onerror = null;
    this.onloadstart = null;
    this.onloadend = null;
    this.onprogress = null;
  }

  readAsText(file) {
    setTimeout(() => {
      this.readyState = 2;
      this.result =
        typeof file === "string"
          ? file
          : "Date,Spend,Clicks\n2023-12-01,1000,500";
      if (this.onload) this.onload({ target: this });
    }, 0);
  }

  readAsDataURL(file) {
    setTimeout(() => {
      this.readyState = 2;
      this.result = "data:text/csv;base64,RGF0ZSxTcGVuZCxDbGlja3M=";
      if (this.onload) this.onload({ target: this });
    }, 0);
  }
};

// Mock URL.createObjectURL for file handling
global.URL.createObjectURL = jest.fn(() => "mocked-object-url");
global.URL.revokeObjectURL = jest.fn();

// Mock Blob for file operations
global.Blob = class Blob {
  constructor(content, options) {
    this.content = content;
    this.type = options?.type || "";
    this.size = content?.join?.("").length || 0;
  }
};

// Mock File constructor
global.File = class File extends global.Blob {
  constructor(content, name, options) {
    super(content, options);
    this.name = name;
    this.lastModified = Date.now();
  }
};

// Component test utilities
global.componentUtils = {
  // Create mock CSV file
  createMockCSVFile: (
    data = "Date,Spend,Clicks\n2023-12-01,1000,500",
    filename = "test.csv"
  ) => {
    return new File([data], filename, { type: "text/csv" });
  },

  // Create mock file list
  createMockFileList: files => {
    const fileList = {
      length: files.length,
      item: index => files[index] || null,
      [Symbol.iterator]: function* () {
        for (let i = 0; i < files.length; i++) {
          yield files[i];
        }
      },
    };

    // Add array-like access
    files.forEach((file, index) => {
      fileList[index] = file;
    });

    return fileList;
  },

  // Mock drag and drop events
  createMockDragEvent: (type, files = []) => {
    const event = new Event(type, { bubbles: true });
    event.dataTransfer = {
      files: global.componentUtils.createMockFileList(files),
      types: ["Files"],
      dropEffect: "copy",
      effectAllowed: "all",
      items: files.map(file => ({
        kind: "file",
        type: file.type,
        getAsFile: () => file,
      })),
    };
    return event;
  },

  // Mock input change event with files
  createMockChangeEvent: (files = []) => {
    const event = new Event("change", { bubbles: true });
    event.target = {
      files: global.componentUtils.createMockFileList(files),
      value: files.map(f => f.name).join(","),
    };
    return event;
  },

  // Sample report data for component testing
  sampleReportData: {
    client_name: "Component Test Client",
    executive_summary:
      "Strong performance across all key metrics this reporting period.",
    metrics: {
      Spend: { current: 1500, previous: 1200, change: "+25.0%" },
      Impressions: { current: 30000, previous: 24000, change: "+25.0%" },
      Clicks: { current: 600, previous: 480, change: "+25.0%" },
      Leads: { current: 60, previous: 48, change: "+25.0%" },
      Conversions: { current: 30, previous: 24, change: "+25.0%" },
      CTR: { current: 0.02, previous: 0.02, change: "0.0%" },
      CVR: { current: 0.05, previous: 0.05, change: "0.0%" },
      CPL: { current: 25, previous: 25, change: "0.0%" },
      CPA: { current: 50, previous: 50, change: "0.0%" },
    },
    insights: [
      "Campaign performance exceeded expectations with 25% growth in spend and leads",
      "Cost efficiency maintained with stable CPL and CPA despite increased volume",
      "Click-through and conversion rates remained consistent indicating good audience quality",
    ],
    recommendations: [
      "Scale current high-performing campaigns with 30-40% budget increases",
      "Implement A/B testing for new ad creative formats",
      "Expand targeting to lookalike audiences based on current converters",
    ],
  },

  // Mock chart data for visualization components
  createMockChartData: (type = "line") => {
    const baseData = [
      { name: "Week 1", value: 100, spend: 1000, leads: 20 },
      { name: "Week 2", value: 120, spend: 1200, leads: 24 },
      { name: "Week 3", value: 110, spend: 1100, leads: 22 },
      { name: "Week 4", value: 140, spend: 1400, leads: 28 },
    ];

    switch (type) {
      case "bar":
        return baseData.map((item, index) => ({
          ...item,
          fill: `hsl(${index * 60}, 70%, 50%)`,
        }));
      case "pie":
        return [
          { name: "Search", value: 400, fill: "#8884d8" },
          { name: "Display", value: 300, fill: "#82ca9d" },
          { name: "Social", value: 200, fill: "#ffc658" },
          { name: "Video", value: 100, fill: "#ff7300" },
        ];
      default:
        return baseData;
    }
  },

  // Custom render function with providers
  renderWithProviders: (ui, options = {}) => {
    const { render } = require("@testing-library/react");

    // Add any providers here (Context, Router, etc.)
    const AllProviders = ({ children }) => {
      return children; // Add providers as needed
    };

    return render(ui, {
      wrapper: AllProviders,
      ...options,
    });
  },

  // Wait for async operations
  waitForAsync: async (callback, timeout = 5000) => {
    const { waitFor } = require("@testing-library/react");
    return waitFor(callback, { timeout });
  },

  // Mock localStorage
  mockLocalStorage: () => {
    const store = {};
    return {
      getItem: jest.fn(key => store[key] || null),
      setItem: jest.fn((key, value) => {
        store[key] = value;
      }),
      removeItem: jest.fn(key => {
        delete store[key];
      }),
      clear: jest.fn(() => {
        Object.keys(store).forEach(key => delete store[key]);
      }),
    };
  },

  // Mock sessionStorage
  mockSessionStorage: () => {
    return global.componentUtils.mockLocalStorage();
  },

  // Common test scenarios for components
  testScenarios: {
    fileUpload: {
      validCSV:
        "Date,Spend,Clicks,Leads\n2023-12-01,1000,200,20\n2023-12-02,1100,220,22",
      invalidCSV: "Not a valid CSV format",
      emptyFile: "",
      largeFile: Array(1000).fill("2023-12-01,1000,200,20").join("\n"),
      unicodeCSV:
        "Date,Spënd,Clïcks\n2023-12-01,1000€,200\n2023-12-02,1100€,220",
    },

    formValidation: {
      validEmail: "test@example.com",
      invalidEmails: [
        "invalid-email",
        "@example.com",
        "test@",
        "test..test@example.com",
      ],
      validClientNames: [
        "Test Client",
        "Company-Name Inc.",
        "Acme Corp. (2023)",
      ],
      invalidClientNames: ["", "   ", null, undefined],
    },

    dataVisualization: {
      trendingUp: { current: 1200, previous: 1000, change: 20 },
      trendingDown: { current: 800, previous: 1000, change: -20 },
      stable: { current: 1000, previous: 1000, change: 0 },
      withNaN: { current: NaN, previous: 1000, change: NaN },
      withZero: { current: 0, previous: 1000, change: -100 },
    },
  },
};

// Mock window methods that might be used in components
Object.defineProperty(window, "localStorage", {
  value: global.componentUtils.mockLocalStorage(),
  writable: true,
});

Object.defineProperty(window, "sessionStorage", {
  value: global.componentUtils.mockSessionStorage(),
  writable: true,
});

// Mock window.matchMedia for responsive components
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: jest.fn().mockImplementation(query => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: jest.fn(),
    removeListener: jest.fn(),
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    dispatchEvent: jest.fn(),
  })),
});

// Mock IntersectionObserver for lazy loading components
global.IntersectionObserver = class IntersectionObserver {
  constructor(callback) {
    this.callback = callback;
  }

  observe() {
    // Mock immediate intersection
    setTimeout(() => {
      this.callback([
        {
          isIntersecting: true,
          boundingClientRect: {},
          intersectionRatio: 1,
          intersectionRect: {},
          rootBounds: {},
          target: {},
          time: Date.now(),
        },
      ]);
    }, 0);
  }

  unobserve() {}
  disconnect() {}
};

// Mock ResizeObserver for responsive components
global.ResizeObserver = class ResizeObserver {
  constructor(callback) {
    this.callback = callback;
  }

  observe() {}
  unobserve() {}
  disconnect() {}
};

// Global cleanup for component tests
afterEach(() => {
  // Clean up any DOM changes
  document.body.innerHTML = "";

  // Reset all mocks
  jest.clearAllMocks();

  // Clean up any timers
  jest.clearAllTimers();
});
