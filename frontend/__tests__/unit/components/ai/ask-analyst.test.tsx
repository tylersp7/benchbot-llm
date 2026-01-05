import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AskAnalyst } from "@/components/ai/AskAnalyst";

// Mock localStorage
const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] || null,
    setItem: (key: string, value: string) => {
      store[key] = value;
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      store = {};
    },
  };
})();
Object.defineProperty(window, "localStorage", { value: localStorageMock });

describe("AskAnalyst component", () => {
  const fetchMock = jest.spyOn(global, "fetch" as any);

  beforeEach(() => {
    jest.clearAllMocks();
    localStorageMock.clear();
    fetchMock.mockImplementation(() =>
      Promise.resolve({
        ok: true,
        json: async () => ({
          data: {
            explanation: "Test explanation from AI",
            recommendations: ["Recommendation 1", "Recommendation 2"],
            citations: [
              {
                source: "Internal Analytics",
                metric: "Spend",
                value: "$1,234",
              },
            ],
            followUpSuggestions: ["What about CTR?", "Show me trends"],
          },
        }),
      })
    );
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  describe("rendering", () => {
    it("renders the chat interface with header", () => {
      render(<AskAnalyst />);
      expect(screen.getByText(/AI Analyst/i)).toBeInTheDocument();
    });

    it("renders simple mode header when mode is simple", () => {
      render(<AskAnalyst mode="simple" />);
      expect(screen.getByText(/AI Assistant/i)).toBeInTheDocument();
    });

    it("shows appropriate placeholder based on mode", () => {
      const { rerender } = render(<AskAnalyst mode="simple" />);
      expect(
        screen.getByPlaceholderText(/Ask a simple question/i)
      ).toBeInTheDocument();

      rerender(<AskAnalyst mode="advanced" />);
      expect(
        screen.getByPlaceholderText(/Explain why conversions/i)
      ).toBeInTheDocument();
    });
  });

  describe("mobile fullscreen mode", () => {
    it("renders close button when mobileFullscreen is true", () => {
      const onClose = jest.fn();
      render(<AskAnalyst mobileFullscreen onClose={onClose} />);

      const closeButton = screen.getByLabelText(/Close chat/i);
      expect(closeButton).toBeInTheDocument();
    });

    it("calls onClose when close button is clicked", async () => {
      const user = userEvent.setup();
      const onClose = jest.fn();
      render(<AskAnalyst mobileFullscreen onClose={onClose} />);

      const closeButton = screen.getByLabelText(/Close chat/i);
      await user.click(closeButton);

      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  describe("sending messages", () => {
    it("sends a message when form is submitted", async () => {
      const user = userEvent.setup();
      render(<AskAnalyst />);

      const textarea = screen.getByRole("textbox");
      await user.type(textarea, "Why did spend increase?");

      const sendButton = screen.getByRole("button", { name: /Send/i });
      await user.click(sendButton);

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledWith(
          "/api/ai/ask-analyst",
          expect.objectContaining({
            method: "POST",
            body: expect.stringContaining("Why did spend increase?"),
          })
        );
      });
    });

    it("displays user message in chat", async () => {
      const user = userEvent.setup();
      render(<AskAnalyst />);

      const textarea = screen.getByRole("textbox");
      await user.type(textarea, "Why did spend increase?");

      const sendButton = screen.getByRole("button", { name: /Send/i });
      await user.click(sendButton);

      expect(
        await screen.findByText("Why did spend increase?")
      ).toBeInTheDocument();
    });

    it("displays AI response with recommendations", async () => {
      const user = userEvent.setup();
      render(<AskAnalyst />);

      const textarea = screen.getByRole("textbox");
      await user.type(textarea, "Explain trends");

      const sendButton = screen.getByRole("button", { name: /Send/i });
      await user.click(sendButton);

      await waitFor(() => {
        expect(
          screen.getByText("Test explanation from AI")
        ).toBeInTheDocument();
      });
      expect(screen.getByText("Recommendation 1")).toBeInTheDocument();
    });

    it("shows follow-up suggestions after AI response", async () => {
      const user = userEvent.setup();
      render(<AskAnalyst />);

      const textarea = screen.getByRole("textbox");
      await user.type(textarea, "Analyze");

      const sendButton = screen.getByRole("button", { name: /Send/i });
      await user.click(sendButton);

      await waitFor(() => {
        expect(screen.getByText("What about CTR?")).toBeInTheDocument();
      });
    });
  });

  describe("error handling", () => {
    it("displays error message when API fails", async () => {
      fetchMock.mockImplementationOnce(() =>
        Promise.resolve({
          ok: false,
          json: async () => ({ error: "API Error" }),
        })
      );

      const user = userEvent.setup();
      render(<AskAnalyst />);

      const textarea = screen.getByRole("textbox");
      await user.type(textarea, "Test");
      const sendButton = screen.getByRole("button", { name: /Send/i });
      await user.click(sendButton);

      await waitFor(() => {
        expect(screen.getByText(/API Error/i)).toBeInTheDocument();
      });
    });

    it("shows error when submitting empty prompt", async () => {
      const user = userEvent.setup();
      render(<AskAnalyst />);

      // Try to submit without typing anything
      const sendButton = screen.getByRole("button", { name: /Send/i });
      // Button should be disabled when textarea is empty
      expect(sendButton).toBeDisabled();
    });
  });

  describe("conversation history", () => {
    it("clears history when clear button is clicked", async () => {
      const user = userEvent.setup();
      render(<AskAnalyst />);

      // Send a message first
      const textarea = screen.getByRole("textbox");
      await user.type(textarea, "Test");
      const sendButton = screen.getByRole("button", { name: /Send/i });
      await user.click(sendButton);

      await waitFor(() => {
        expect(
          screen.getByText("Test explanation from AI")
        ).toBeInTheDocument();
      });

      // Clear history
      const clearButton = screen.getByLabelText(/Clear conversation/i);
      await user.click(clearButton);

      expect(
        screen.queryByText("Test explanation from AI")
      ).not.toBeInTheDocument();
    });

    it("saves conversation to localStorage", async () => {
      const user = userEvent.setup();
      render(<AskAnalyst />);

      const textarea = screen.getByRole("textbox");
      await user.type(textarea, "Test");
      const sendButton = screen.getByRole("button", { name: /Send/i });
      await user.click(sendButton);

      await waitFor(() => {
        expect(
          screen.getByText("Test explanation from AI")
        ).toBeInTheDocument();
      });

      // Check localStorage
      const saved = localStorageMock.getItem("askAnalyst_history");
      expect(saved).toBeTruthy();
      expect(JSON.parse(saved!)).toHaveLength(2); // user + assistant messages
    });
  });

  describe("loading state", () => {
    it("shows loading indicator while waiting for response", async () => {
      fetchMock.mockImplementationOnce(() => new Promise(() => {})); // Never resolves

      const user = userEvent.setup();
      render(<AskAnalyst />);

      const textarea = screen.getByRole("textbox");
      await user.type(textarea, "Test");
      const sendButton = screen.getByRole("button", { name: /Send/i });
      await user.click(sendButton);

      expect(await screen.findByText(/Analyzing/i)).toBeInTheDocument();
    });
  });

  describe("touch targets", () => {
    it("has adequate touch target sizes for mobile", () => {
      render(<AskAnalyst />);

      const sendButton = screen.getByRole("button", { name: /Send/i });

      // Button should have min-h-[48px] class
      expect(sendButton.className).toContain("min-h-[48px]");
      expect(sendButton.className).toContain("min-w-[48px]");
    });
  });
});
