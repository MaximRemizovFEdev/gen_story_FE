import type { CSSProperties } from "react";

export interface BookViewerProps {
  storyId: string;
  title?: string;
  onClose: () => void;
}

export type BookViewerStatus = "loading" | "ready" | "error";

export interface CoverPage {
  id: string;
  kind: "cover";
  title: string;
  imageUrl: string;
  text: "";
}

export interface ScenePage {
  id: string;
  kind: "scene";
  imageUrl: string;
  text: string;
}

export type BookPageData = CoverPage | ScenePage;

export type BookPageStyle = CSSProperties & {
  "--book-page-width": string;
  "--book-page-height": string;
  "--book-panel-x": string;
  "--book-panel-bottom": string;
  "--book-panel-width": string;
  "--book-panel-padding": string;
  "--book-text-width": string;
};
