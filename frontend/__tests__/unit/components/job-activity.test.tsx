import React from "react";
import { render, screen } from "@testing-library/react";
import JobActivity, { JobEntry } from "../../../components/JobActivity";

describe("JobActivity Component", () => {
  const mockJobs: JobEntry[] = [
    {
      id: "job-1",
      kind: "ingest",
      refId: "upload:123",
      status: "success",
      createdAt: "2025-10-17T10:00:00Z",
      updatedAt: "2025-10-17T10:05:00Z",
      payload: { inserted: 100 },
    },
    {
      id: "job-2",
      kind: "forecast_accuracy",
      status: "running",
      createdAt: "2025-10-17T11:00:00Z",
      updatedAt: "2025-10-17T11:00:00Z",
    },
    {
      id: "job-3",
      kind: "report_generation",
      refId: "report:456",
      status: "error",
      createdAt: "2025-10-17T12:00:00Z",
      updatedAt: "2025-10-17T12:01:00Z",
      errorMessage: "Failed to generate PDF: Out of memory",
    },
  ];

  it("renders nothing when jobs array is empty", () => {
    const { container } = render(<JobActivity jobs={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it("renders nothing when jobs is undefined", () => {
    const { container } = render(<JobActivity jobs={undefined as any} />);
    expect(container.firstChild).toBeNull();
  });

  it("renders job activity header", () => {
    render(<JobActivity jobs={mockJobs} />);
    expect(screen.getByText("Job Activity")).toBeInTheDocument();
  });

  it("renders all job entries", () => {
    render(<JobActivity jobs={mockJobs} />);
    expect(screen.getByText("ingest")).toBeInTheDocument();
    expect(screen.getByText("forecast_accuracy")).toBeInTheDocument();
    expect(screen.getByText("report_generation")).toBeInTheDocument();
  });

  it("displays correct status badges", () => {
    render(<JobActivity jobs={mockJobs} />);
    expect(screen.getByText("SUCCESS")).toBeInTheDocument();
    expect(screen.getByText("RUNNING")).toBeInTheDocument();
    expect(screen.getByText("ERROR")).toBeInTheDocument();
  });

  it("displays refId when provided", () => {
    render(<JobActivity jobs={mockJobs} />);
    expect(screen.getByText(/Ref: upload:123/)).toBeInTheDocument();
    expect(screen.getByText(/Ref: report:456/)).toBeInTheDocument();
  });

  it("does not display refId section when not provided", () => {
    render(<JobActivity jobs={[mockJobs[1]]} />);
    expect(screen.queryByText(/Ref:/)).not.toBeInTheDocument();
  });

  it("displays error message for failed jobs", () => {
    render(<JobActivity jobs={mockJobs} />);
    expect(
      screen.getByText("Failed to generate PDF: Out of memory")
    ).toBeInTheDocument();
  });

  it("only shows error message for error status jobs", () => {
    render(<JobActivity jobs={mockJobs.slice(0, 2)} />);
    expect(screen.queryByText(/Failed to/)).not.toBeInTheDocument();
  });

  it("formats timestamps correctly", () => {
    render(<JobActivity jobs={mockJobs} />);
    // Check that Updated text appears
    expect(screen.getAllByText(/Updated/)).toHaveLength(3);
  });

  it("applies correct status badge styling", () => {
    const { container } = render(<JobActivity jobs={mockJobs} />);

    // Check for success badge (green)
    const successBadge = screen.getByText("SUCCESS");
    expect(successBadge).toHaveClass("bg-green-100", "text-green-700");

    // Check for running badge (blue)
    const runningBadge = screen.getByText("RUNNING");
    expect(runningBadge).toHaveClass("bg-blue-100", "text-blue-700");

    // Check for error badge (red)
    const errorBadge = screen.getByText("ERROR");
    expect(errorBadge).toHaveClass("bg-red-100", "text-red-700");
  });

  it("has data-pdf-exclude attribute on container", () => {
    const { container } = render(<JobActivity jobs={mockJobs} />);
    const mainDiv = container.querySelector("[data-pdf-exclude]");
    expect(mainDiv).toBeInTheDocument();
  });

  it("renders jobs in the order provided", () => {
    render(<JobActivity jobs={mockJobs} />);
    const jobKinds = screen.getAllByText(
      /ingest|forecast_accuracy|report_generation/
    );
    expect(jobKinds[0]).toHaveTextContent("ingest");
    expect(jobKinds[1]).toHaveTextContent("forecast_accuracy");
    expect(jobKinds[2]).toHaveTextContent("report_generation");
  });

  it("handles queued status correctly", () => {
    const queuedJob: JobEntry = {
      id: "job-queued",
      kind: "ingest",
      status: "queued",
      createdAt: "2025-10-17T10:00:00Z",
      updatedAt: "2025-10-17T10:00:00Z",
    };

    render(<JobActivity jobs={[queuedJob]} />);
    const queuedBadge = screen.getByText("QUEUED");
    expect(queuedBadge).toHaveClass("bg-gray-100", "text-gray-700");
  });

  it("handles missing payload gracefully", () => {
    const jobWithoutPayload: JobEntry = {
      id: "job-no-payload",
      kind: "maintenance",
      status: "success",
      createdAt: "2025-10-17T10:00:00Z",
      updatedAt: "2025-10-17T10:05:00Z",
    };

    const { container } = render(<JobActivity jobs={[jobWithoutPayload]} />);
    expect(screen.getByText("maintenance")).toBeInTheDocument();
    expect(screen.getByText("SUCCESS")).toBeInTheDocument();
  });

  it("renders with proper accessibility structure", () => {
    render(<JobActivity jobs={mockJobs} />);
    const list = screen.getByRole("list");
    expect(list).toBeInTheDocument();

    const listItems = screen.getAllByRole("listitem");
    expect(listItems).toHaveLength(3);
  });
});
