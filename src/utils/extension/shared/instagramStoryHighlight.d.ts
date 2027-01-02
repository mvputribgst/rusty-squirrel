export interface StoryTarget {
  username: string;
  mediaId: string | null;
}

export type ParsedInstagramStoryTarget =
  | { kind: 'highlight'; highlightId: string; mediaId: string | null }
  | { kind: 'story'; username: string; mediaId: string | null };

export interface NormalizedHighlightSlide {
  id: string;
  pk: string;
  parentMediaId?: string;
  fullMediaId?: string;
  shortcode: string;
  slideIndex?: number;
  username: string;
  category?: 'highlight';
  highlightName: string;
  format: 'photo' | 'video';
  isVideoPosterOnly?: boolean;
  url: string;
  thumbnailUrl: string;
  width: number;
  height: number;
  takenAt: string;
}

export interface NormalizedStorySlide {
  id: string;
  pk: string;
  parentMediaId?: string;
  fullMediaId?: string;
  shortcode: string;
  slideIndex?: number;
  username: string;
  userId?: string;
  category?: 'story';
  format: 'photo' | 'video';
  isVideoPosterOnly?: boolean;
  url: string;
  thumbnailUrl: string;
  width: number;
  height: number;
  takenAt: string;
}

export interface StoryReelExtractTarget {
  username?: string;
  userId?: string;
  mediaId?: string;
}

export interface StorySlideLike {
  id?: string;
  pk?: string;
  format?: 'photo' | 'video' | string;
  isVideoPosterOnly?: boolean;
  url?: string;
  thumbnailUrl?: string;
}

export interface SelectCurrentStorySlideOptions {
  activeMediaId?: string | null;
  snapshotToken?: string | null;
  liveToken?: string | null;
  snapshotBarIndex?: number;
  snapshotBarCount?: number;
  liveBarIndex?: number;
}

export interface InstagramStoryHighlightEngine {
  extractHighlightIdFromUrl: (url: string) => string | null;
  extractStoryMediaIdFromUrl: (url: string) => string | null;
  extractStoryTargetFromUrl: (url: string) => StoryTarget | null;
  parseInstagramStoryOrHighlightUrl: (
    href: string | null | undefined
  ) => ParsedInstagramStoryTarget | null;
  parseInstagramMaybeNdjson: (rawText: string) => unknown[];
  resolveActiveSlideIndexFromRatios: (ratios: number[]) => number;
  extractCdnFilenameToken: (url: string | null | undefined) => string;
  extractInstagramHighlightReelItems: (
    payload: unknown,
    highlightId: string,
    fallbackUsername?: string
  ) => NormalizedHighlightSlide[];
  extractInstagramStoryReelItems: (
    payload: unknown,
    target?: StoryReelExtractTarget
  ) => NormalizedStorySlide[];
  canShortCircuitStoryHook: (
    items: StorySlideLike[] | null | undefined,
    source: string,
    effectiveMediaId: string | null | undefined,
    downloadAll: boolean,
    hasVisibleVideo?: boolean,
    expectedSlideCount?: number
  ) => boolean;
  selectCurrentStorySlide: <T extends StorySlideLike>(
    items: T[] | null | undefined,
    opts?: SelectCurrentStorySlideOptions
  ) => T[];
}

export declare function createInstagramStoryHighlightEngine(): InstagramStoryHighlightEngine;

export declare const extractHighlightIdFromUrl: InstagramStoryHighlightEngine['extractHighlightIdFromUrl'];
export declare const extractStoryMediaIdFromUrl: InstagramStoryHighlightEngine['extractStoryMediaIdFromUrl'];
export declare const extractStoryTargetFromUrl: InstagramStoryHighlightEngine['extractStoryTargetFromUrl'];
export declare const parseInstagramStoryOrHighlightUrl: InstagramStoryHighlightEngine['parseInstagramStoryOrHighlightUrl'];
export declare const parseInstagramMaybeNdjson: InstagramStoryHighlightEngine['parseInstagramMaybeNdjson'];
export declare const resolveActiveSlideIndexFromRatios: InstagramStoryHighlightEngine['resolveActiveSlideIndexFromRatios'];
export declare const extractCdnFilenameToken: InstagramStoryHighlightEngine['extractCdnFilenameToken'];
export declare const extractInstagramHighlightReelItems: InstagramStoryHighlightEngine['extractInstagramHighlightReelItems'];
export declare const extractInstagramStoryReelItems: InstagramStoryHighlightEngine['extractInstagramStoryReelItems'];
export declare const canShortCircuitStoryHook: InstagramStoryHighlightEngine['canShortCircuitStoryHook'];
export declare const selectCurrentStorySlide: InstagramStoryHighlightEngine['selectCurrentStorySlide'];
