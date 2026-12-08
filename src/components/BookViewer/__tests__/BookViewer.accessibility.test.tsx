import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

  it.each(["loading", "error", "ready"])("contains keyboard focus and restores the background after closing from %s", async (status) => {
    const user = userEvent.setup();
    const root = document.createElement("div");
    root.id = "root";
    root.setAttribute("aria-hidden", "false");
    document.body.append(root);
    const opener = document.createElement("button");
    opener.textContent = "Open";
    root.append(opener);
    opener.focus();
    document.body.style.overflow = "auto";
    const pending = deferred();
    if (status === "loading") vi.mocked(apiService.getStoryBook).mockReturnValueOnce(pending.promise);
    if (status === "error") vi.mocked(apiService.getStoryBook).mockRejectedValueOnce(new Error("Offline"));
    const onClose = vi.fn();
    const view = render(<BookViewer storyId="story-1" onClose={onClose} />);
    try {
      if (status === "error") await screen.findByRole("alert");
      if (status === "ready") await screen.findByText("1 / 3");
      const close = screen.getByRole("button", { name: /закрыть просмотр/i });
      const last = status === "ready" ? screen.getByRole("button", { name: /вперёд/i })
        : status === "error" ? screen.getByRole("button", { name: /повторить/i }) : close;
      expect(close).toHaveFocus();
      expect(root).toHaveAttribute("inert");
      expect(root).toHaveAttribute("aria-hidden", "true");
      expect(document.body.style.overflow).toBe("hidden");
      await user.tab({ shift: true });
      expect(last).toHaveFocus();
      await user.tab();
      expect(close).toHaveFocus();
      opener.focus();
      expect(close).toHaveFocus();
      await user.keyboard("{Escape}");
      await user.click(close);
      expect(onClose).toHaveBeenCalledTimes(2);
      view.unmount();
      expect(root).not.toHaveAttribute("inert");
      expect(root).toHaveAttribute("aria-hidden", "false");
      expect(document.body.style.overflow).toBe("auto");
      expect(document.documentElement.style.overflow).toBe("");
      expect(opener).toHaveFocus();
      expect(vi.mocked(apiService.getStoryBook).mock.calls[0][1]?.aborted).toBe(true);
    } finally {
      view.unmount();
      root.remove();
      document.body.style.overflow = "";
    }
  });

  it("preserves a background that was already inert", () => {
    const root = document.createElement("div");
    root.id = "root";
    root.setAttribute("inert", "");
    root.setAttribute("aria-hidden", "true");
    document.body.append(root);
    vi.mocked(apiService.getStoryBook).mockReturnValueOnce(new Promise(() => {}));
    const view = render(<BookViewer storyId="story-1" onClose={vi.fn()} />);
    view.unmount();
    expect(root).toHaveAttribute("inert");
    expect(root).toHaveAttribute("aria-hidden", "true");
    root.remove();
  });

  it("seeks with an accessible range without a second keyboard transition", async () => {
    render(<BookViewer storyId="story-1" onClose={vi.fn()} />);
    await screen.findByText("1 / 3");
    const range = screen.getByRole("slider", { name: /выбрать страницу/i });
    expect(range).toHaveAttribute("aria-valuetext", "Страница 1 из 3");
    fireEvent.change(range, { target: { value: "2" } });
    expect(screen.getByText("2 / 3")).toBeInTheDocument();
    fireEvent.keyDown(range, { key: "ArrowRight" });
    expect(screen.getByText("2 / 3")).toBeInTheDocument();
  });
});
