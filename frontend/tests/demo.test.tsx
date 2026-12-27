import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import DemoApp from "../src/DemoApp";

describe("static interactive demo", () => {
  it("shows the launch film with a poster and lets visitors skip directly into the demo", () => {
    render(<DemoApp />);
    const video = document.querySelector("video");
    expect(video).toHaveAttribute("poster", expect.stringContaining("bloodprobe-launch-poster.webp"));
    expect(video).toHaveAttribute("src", expect.stringContaining("bloodprobe-launch-intro.mp4"));
    expect((video as HTMLVideoElement).muted).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Skip intro" }));
    expect(document.querySelector("video")).toBeNull();
    expect(screen.getByText("STATIC DEMO · NO BACKEND")).toBeInTheDocument();
  });

  it("runs synthetic warning, ignored-header, optional-field, and breaking-change flows without API calls", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    render(<DemoApp />);
    expect(screen.getByText("STATIC DEMO · NO BACKEND")).toBeInTheDocument();
    expect(screen.getByText(/Synthetic fixtures only/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Compare" }));
    fireEvent.change(screen.getByLabelText("Candidate snapshot"), { target: { value: "catalog-v2-header-drift" } });
    fireEvent.click(screen.getByRole("button", { name: "Run fixture comparison" }));
    expect(screen.getByText("PassWithWarnings")).toBeInTheDocument();
    expect(screen.getByText("/response/headers/date")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Compare" }));
    fireEvent.change(screen.getByLabelText("Candidate snapshot"), { target: { value: "catalog-v2-header-drift" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Ignore volatile headers" }));
    fireEvent.click(screen.getByRole("button", { name: "Run fixture comparison" }));
    expect(screen.getByText("No contract-breaking differences")).toBeInTheDocument();
    expect(screen.getByText("date, age, cf-ray, report-to")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Compare" }));
    fireEvent.change(screen.getByLabelText("Candidate snapshot"), { target: { value: "catalog-v2-optional" } });
    fireEvent.click(screen.getByRole("button", { name: "Run fixture comparison" }));
    expect(screen.getByText("JsonFieldAdded")).toBeInTheDocument();
    expect(screen.getByText("/customer/plan")).toBeInTheDocument();
    expect(screen.getByText("Pass")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Compare" }));
    fireEvent.change(screen.getByLabelText("Candidate snapshot"), { target: { value: "catalog-v2-breaking" } });
    fireEvent.click(screen.getByRole("button", { name: "Run fixture comparison" }));
    expect(screen.getByText("Breaking response behavior detected")).toBeInTheDocument();
    expect(screen.getByText("Fail")).toBeInTheDocument();
    expect(screen.getByText("Customer email is present")).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
