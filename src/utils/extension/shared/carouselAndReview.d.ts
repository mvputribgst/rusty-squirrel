export interface SavedReviewKeyInput {
  key: string;
  reviewActive: boolean;
  busy: boolean;
  batchRunning: boolean;
  hasOpenPostDialog: boolean;
  isEditableTarget: boolean;
  hasModifier: boolean;
  isRepeat: boolean;
  reachedEnd?: boolean;
}

export type SavedReviewKeyAction =
  | 'stash_unsave_next'
  | 'skip_next'
  | 'next_slide'
  | 'end_reached'
  | 'exit'
  | 'ignore';

export type ProfileReviewKeyAction =
  | 'stash_next'
  | 'skip_next'
  | 'next_slide'
  | 'end_reached'
  | 'exit'
  | 'ignore';

export interface ModalNextButtonCandidate {
  label: string;
  centerX: number;
  centerY: number;
  isOutsidePostCard: boolean;
  insideMediaFrame: boolean;
}

export interface PostButtonRenderSnapshot {
  iconKey: string;
  labelText: string;
  titleText: string;
  styleKey: string;
}

export type CarouselWheelDirection = 'next' | 'prev';
export type CarouselWheelAxis = 'x' | 'y';

export interface CarouselWheelDecisionInput {
  enabled: boolean;
  deltaY: number;
  deltaX: number;
  horizontalDeltaSum?: number;
  hasModifier: boolean;
  insideMediaStage: boolean;
  insideScrollableOverlay: boolean;
  hasNextButton: boolean;
  hasPrevButton: boolean;
  nowMs: number;
  lastStepAtMs: number;
  lastDirection: CarouselWheelDirection | null;
  cooldownMs?: number;
  horizontalCooldownMs?: number;
}

export interface CarouselWheelDecision {
  action: 'next' | 'prev' | 'absorb_cooldown' | 'passthrough';
  preventDefault: boolean;
  axis?: CarouselWheelAxis | null;
}

export interface CarouselSlideButtonCandidate extends ModalNextButtonCandidate {
  isChevronHint?: boolean;
}

export interface CarouselAndReviewEngine {
  resolveDockInitialCollapsed: (
    storedPref: string | null | undefined,
    defaultCollapsed?: boolean
  ) => boolean;
  clampDockCoordinates: (
    left: number,
    top: number,
    width: number,
    height: number,
    viewportWidth: number,
    viewportHeight: number,
    margin?: number
  ) => { left: number; top: number };
  classifySavedReviewKeyEvent: (input: SavedReviewKeyInput) => SavedReviewKeyAction;
  classifyProfileReviewKeyEvent: (input: SavedReviewKeyInput) => ProfileReviewKeyAction;
  pickModalNextPostButtonIndex: (
    candidates: ModalNextButtonCandidate[],
    dialogRect: { left: number; right: number; width: number },
    viewportWidth: number
  ) => number;
  pickModalNextSlideButtonIndex: (
    candidates: ModalNextButtonCandidate[],
    dialogRect: { left: number; right: number; width: number },
    viewportWidth: number
  ) => number;
  computePostButtonDomPatch: (
    prev: Partial<PostButtonRenderSnapshot> | null | undefined,
    next: PostButtonRenderSnapshot
  ) => {
    updateIcon: boolean;
    updateLabel: boolean;
    updateTitle: boolean;
    updateStyle: boolean;
  };
  decideCarouselWheelNavigation: (input: CarouselWheelDecisionInput) => CarouselWheelDecision;
  pickCarouselSlideButtonIndex: (
    candidates: CarouselSlideButtonCandidate[],
    direction: CarouselWheelDirection,
    containerRect: { left: number; right: number; width: number },
    viewportWidth: number
  ) => number;
}

export declare function createCarouselAndReviewEngine(): CarouselAndReviewEngine;

export declare const resolveDockInitialCollapsed: CarouselAndReviewEngine['resolveDockInitialCollapsed'];
export declare const clampDockCoordinates: CarouselAndReviewEngine['clampDockCoordinates'];
export declare const classifySavedReviewKeyEvent: CarouselAndReviewEngine['classifySavedReviewKeyEvent'];
export declare const classifyProfileReviewKeyEvent: CarouselAndReviewEngine['classifyProfileReviewKeyEvent'];
export declare const pickModalNextPostButtonIndex: CarouselAndReviewEngine['pickModalNextPostButtonIndex'];
export declare const pickModalNextSlideButtonIndex: CarouselAndReviewEngine['pickModalNextSlideButtonIndex'];
export declare const computePostButtonDomPatch: CarouselAndReviewEngine['computePostButtonDomPatch'];
export declare const decideCarouselWheelNavigation: CarouselAndReviewEngine['decideCarouselWheelNavigation'];
export declare const pickCarouselSlideButtonIndex: CarouselAndReviewEngine['pickCarouselSlideButtonIndex'];
