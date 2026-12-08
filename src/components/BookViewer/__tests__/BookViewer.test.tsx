import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import apiService from "../../../services/ApiService";
import { BookViewer } from "../BookViewer";
import { book, deferred } from "./fixtures";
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

  it("loads a fresh book request and starts on the cover", async () => {
    render(<BookViewer storyId="story-1" title="Fallback" onClose={vi.fn()} />);

    expect(screen.getByText(/загружаем книгу/i)).toBeInTheDocument();
    await waitFor(() =>
      expect(apiService.getStoryBook).toHaveBeenCalledWith(
        "story-1",
        expect.any(AbortSignal),
      ),
    );
    expect(await screen.findByRole("dialog", { name: "Read me" })).toBeInTheDocument();
    await waitFor(() => expect(document.querySelector(".book-viewer__text-panel")).toHaveTextContent("Read me"));
    expect(screen.getByText("1 / 3")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /обложка книги/i })).toHaveAttribute(
      "src",
      "/api/stories/story-1/cover",
    );
    expect(screen.getByRole("button", { name: /назад/i })).toBeDisabled();
  });

  it("keeps scene order from the response and navigates without cycling", async () => {
    render(<BookViewer storyId="story-1" title="Fallback" onClose={vi.fn()} />);
    await screen.findByText("1 / 3");

    fireEvent.click(screen.getByRole("button", { name: /вперёд/i }));
    expect(screen.getByText("2 / 3")).toBeInTheDocument();
    expect(await screen.findByText("First scene text")).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(screen.getByText("3 / 3")).toBeInTheDocument();
    expect(await screen.findByText("<script>alert(1)</script>")).toBeInTheDocument();
    expect(screen.queryByRole("script")).not.toBeInTheDocument();

    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(screen.getByText("3 / 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /вперёд/i })).toBeDisabled();

    fireEvent.keyDown(document, { key: "ArrowLeft" });
    expect(screen.getByText("2 / 3")).toBeInTheDocument();
  });

  it("shows image failures without hiding scene text or navigation", async () => {
    render(<BookViewer storyId="story-1" title="Fallback" onClose={vi.fn()} />);
    await screen.findByText("1 / 3");
    fireEvent.click(screen.getByRole("button", { name: /вперёд/i }));
    await screen.findByText("First scene text");

    fireEvent.error(document.querySelector(".book-viewer__page-image")!);

    expect(screen.getByText(/изображение страницы недоступно/i)).toBeInTheDocument();
    expect(
      screen.getAllByText("First scene text").some((node) =>
        node.closest(".book-viewer__text-panel"),
      ),
    ).toBe(true);
    expect(screen.getByRole("button", { name: /вперёд/i })).toBeEnabled();
  });

  it("supports retry after a local book loading error", async () => {
    vi.mocked(apiService.getStoryBook)
      .mockRejectedValueOnce(Object.assign(new Error("network down"), { status: 404 }))
      .mockResolvedValueOnce(book);

    render(<BookViewer storyId="story-1" title="Fallback" onClose={vi.fn()} />);

    expect(await screen.findByRole("alert")).toHaveTextContent(/недоступна/i);
    fireEvent.click(screen.getByRole("button", { name: /повторить/i }));

    expect(await screen.findByText("1 / 3")).toBeInTheDocument();
    expect(apiService.getStoryBook).toHaveBeenCalledTimes(2);
  });

  it("closes with Escape and ignores late responses after unmount", async () => {
    const request = deferred();
    const onClose = vi.fn();
    vi.mocked(apiService.getStoryBook).mockReturnValue(request.promise);

    const view = render(
      <BookViewer storyId="story-1" title="Fallback" onClose={onClose} />,
    );
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    view.unmount();
    request.resolve(book);
    await Promise.resolve();
    expect(screen.queryByText("Read me")).not.toBeInTheDocument();
  });

  it("resets to the cover when switching books", async () => {
    const secondBook = {
      ...book,
      storyId: "story-2",
      title: "Second",
      cover: { imageUrl: "/api/stories/story-2/cover" },
      scenes: [],
    };
    vi.mocked(apiService.getStoryBook)
      .mockResolvedValueOnce(book)
      .mockResolvedValueOnce(secondBook);
    const view = render(
      <BookViewer storyId="story-1" title="First" onClose={vi.fn()} />,
    );
    await screen.findByText("1 / 3");
    fireEvent.click(screen.getByRole("button", { name: /вперёд/i }));
    expect(screen.getByText("2 / 3")).toBeInTheDocument();

    view.rerender(<BookViewer storyId="story-2" title="Second" onClose={vi.fn()} />);

    expect(await screen.findByText("1 / 1")).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Second" })).toBeInTheDocument();
  });

  it("does not skip the cover after arrows are pressed while loading", async () => {
    const request = deferred();
    vi.mocked(apiService.getStoryBook).mockReturnValueOnce(request.promise);
    render(<BookViewer storyId="story-1" onClose={vi.fn()} />);
    fireEvent.keyDown(document, { key: "ArrowRight" });
    await act(async () => request.resolve(book));
    expect(screen.getByText("1 / 3")).toBeInTheDocument();
  });

  it("ignores a stale response after switching books", async () => {
    const oldRequest = deferred();
    vi.mocked(apiService.getStoryBook).mockReturnValueOnce(oldRequest.promise);
    const view = render(<BookViewer storyId="old" onClose={vi.fn()} />);
    const signal = vi.mocked(apiService.getStoryBook).mock.calls[0][1];
    view.rerender(<BookViewer storyId="story-1" onClose={vi.fn()} />);
    await screen.findByText("Read me");
    await act(async () => oldRequest.resolve({ ...book, title: "Stale" }));
    expect(signal?.aborted).toBe(true);
    expect(screen.queryByText("Stale")).not.toBeInTheDocument();
  });

  it("collapses scene text and resets it after leaving and returning", async () => {
    render(<BookViewer storyId="story-1" onClose={vi.fn()} />);
    await screen.findByText("1 / 3");
    expect(screen.queryByRole("button", { name: /свернуть текст/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /вперёд/i }));
    const collapse = await screen.findByRole("button", { name: /свернуть текст/i });
    fireEvent.click(collapse);
    expect(screen.queryByText("First scene text")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /вперёд/i }));
    fireEvent.click(screen.getByRole("button", { name: /назад/i }));
    expect(await screen.findByText("First scene text")).toBeInTheDocument();
  });

  it("downloads PDF explicitly without changing the current page", async () => {
    render(<BookViewer storyId="story-1" onClose={vi.fn()} />);
    await screen.findByText("1 / 3");
    expect(apiService.downloadBook).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /вперёд/i }));
    fireEvent.click(screen.getByRole("button", { name: /скачать pdf/i }));
    await waitFor(() => expect(apiService.downloadBook).toHaveBeenCalledWith("story-1"));
    expect(screen.getByText("2 / 3")).toBeInTheDocument();
  });
});
