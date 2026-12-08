import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import apiService from "../../../services/ApiService";
import { BookViewer } from "../BookViewer";
import { book } from "./fixtures";
vi.mock("../../../services/ApiService", () => ({
  default: {
    getStoryBook: vi.fn(),
    downloadBook: vi.fn(),
  },
}));

describe("BookViewer", () => {
  beforeEach(() => {
    vi.mocked(apiService.getStoryBook).mockResolvedValue(book);
    vi.mocked(apiService.downloadBook).mockResolvedValue(new Blob(["pdf"]));
  });

  it("only navigates deliberate single-pointer horizontal gestures", async () => {
    render(<BookViewer storyId="story-1" onClose={vi.fn()} />);
    await screen.findByText("1 / 3");
    const stage = document.querySelector(".book-viewer__stage")!;
    const pointer = (type: string, x: number, y: number, extra: Partial<PointerEvent> = {}) => {
      const event = new Event(type, { bubbles: true });
      Object.assign(event, { pointerType: "touch", pointerId: 1, isPrimary: true, clientX: x, clientY: y, ...extra });
      fireEvent(stage, event);
    };
    pointer("pointerdown", 200, 100);
    pointer("pointerup", 100, 100);
    expect(screen.getByText("2 / 3")).toBeInTheDocument();
    pointer("pointerdown", 200, 100);
    pointer("pointercancel", 200, 100);
    pointer("pointerup", 100, 100);
    pointer("pointerdown", 200, 100);
    pointer("pointerdown", 180, 100, { pointerId: 2, isPrimary: false });
    pointer("pointerup", 100, 100);
    pointer("pointerdown", 200, 100);
    pointer("pointerup", 180, 200);
    expect(screen.getByText("2 / 3")).toBeInTheDocument();
    vi.spyOn(window, "getSelection").mockReturnValue({
      toString: () => "Selected text",
    } as Selection);
    pointer("pointerdown", 200, 100);
    pointer("pointerup", 100, 100);
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(screen.getByText("2 / 3")).toBeInTheDocument();
  });
});
