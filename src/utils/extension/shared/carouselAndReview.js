/**
 * Single-source, browser-safe & minification-safe Carousel, Review Mode, and Dock engine.
 * Executed directly by TypeScript (`rustEngine.ts` + tests) AND serialized into
 * generated `content.js` via `createCarouselAndReviewEngine.toString()`.
 *
 * IMPORTANT: Keep all logic inside `createCarouselAndReviewEngine` completely
 * self-contained (zero external references) so `factory.toString()` works cleanly
 * across native Node v22, tsx, Vite dev, and minified Vite production builds.
 */
export function createCarouselAndReviewEngine() {
  function resolveDockInitialCollapsed(storedPref, defaultCollapsed = true) {
    if (storedPref === '0') return false;
    if (storedPref === '1') return true;
    return Boolean(defaultCollapsed);
  }

  function clampDockCoordinates(
    left,
    top,
    width,
    height,
    viewportWidth,
    viewportHeight,
    margin = 8
  ) {
    const safeW = Math.max(36, Number.isFinite(width) ? width : 36);
    const safeH = Math.max(36, Number.isFinite(height) ? height : 36);
    const maxLeft = Math.max(margin, viewportWidth - safeW - margin);
    const maxTop = Math.max(margin, viewportHeight - safeH - margin);
    return {
      left: Math.round(Math.min(Math.max(margin, left), maxLeft)),
      top: Math.round(Math.min(Math.max(margin, top), maxTop)),
    };
  }

  function classifySavedReviewKeyEvent(input) {
    if (!input || !input.reviewActive || input.batchRunning || input.hasModifier || input.isRepeat) {
      return 'ignore';
    }
    const normalizedKey = String(input.key || '').trim().toLowerCase();
    if (normalizedKey === 'escape') {
      return 'exit';
    }
    if (input.isEditableTarget || input.busy) {
      return 'ignore';
    }
    if (input.reachedEnd && (normalizedKey === 'y' || normalizedKey === 'n')) {
      return 'end_reached';
    }
    if (!input.hasOpenPostDialog) {
      return 'ignore';
    }
    if (normalizedKey === 'h') return 'next_slide';
    if (normalizedKey === 'y') return 'stash_unsave_next';
    if (normalizedKey === 'n') return 'skip_next';
    return 'ignore';
  }

  function classifyProfileReviewKeyEvent(input) {
    const action = classifySavedReviewKeyEvent(input);
    if (action === 'stash_unsave_next') return 'stash_next';
    return action;
  }

  function pickModalNextPostButtonIndex(candidates, dialogRect, viewportWidth) {
    if (!Array.isArray(candidates) || candidates.length === 0) return -1;
    const nextLabelRe = /^(next|berikutnya|selanjutnya|next post|postingan berikutnya)$/i;
    const prevLabelRe = /(previous|prev|sebelumnya|go back|back|kembali)/i;

    let bestIdx = -1;
    let bestScore = -Infinity;
    const isWideSplitModal = dialogRect.width >= 680;

    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      const cleanLabel = String((c && c.label) || '').trim();
      if (!nextLabelRe.test(cleanLabel) || prevLabelRe.test(cleanLabel)) continue;
      if (c.insideMediaFrame) continue;

      const nearViewportRight = c.centerX >= Math.max(dialogRect.right - 64, viewportWidth - 140);
      if (!c.isOutsidePostCard && isWideSplitModal && !nearViewportRight) {
        continue;
      }

      const score = (c.isOutsidePostCard ? 10000 : 0) + (nearViewportRight ? 5000 : 0) + c.centerX;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    return bestIdx;
  }

  function pickModalNextSlideButtonIndex(candidates, dialogRect, viewportWidth) {
    if (!Array.isArray(candidates) || candidates.length === 0) return -1;
    const nextSlideLabelRe =
      /^(next|berikutnya|selanjutnya|next slide|slide berikutnya|go forward|forward|maju)$/i;
    const prevOrPostRe =
      /(previous|prev|sebelumnya|go back|back|kembali|next post|postingan berikutnya)/i;

    let bestIdx = -1;
    let bestScore = -Infinity;
    const isWideSplitModal = dialogRect.width >= 680;
    const outerRightThreshold = Math.max(dialogRect.right - 64, viewportWidth - 140);

    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      const cleanLabel = String((c && c.label) || '').trim();
      if (!nextSlideLabelRe.test(cleanLabel) || prevOrPostRe.test(cleanLabel)) continue;
      if (c.isOutsidePostCard) continue;

      const nearViewportRight = c.centerX >= outerRightThreshold;
      if (!c.insideMediaFrame) {
        if (nearViewportRight) continue;
        if (isWideSplitModal && c.centerX >= dialogRect.left + dialogRect.width * 0.78) {
          continue;
        }
      } else if (isWideSplitModal && nearViewportRight) {
        continue;
      }

      const score = (c.insideMediaFrame ? 10000 : 0) + c.centerX;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    return bestIdx;
  }

  function computePostButtonDomPatch(prev, next) {
    return {
      updateIcon: (prev ? prev.iconKey : undefined) !== next.iconKey,
      updateLabel: (prev ? prev.labelText : undefined) !== next.labelText,
      updateTitle: (prev ? prev.titleText : undefined) !== next.titleText,
      updateStyle: (prev ? prev.styleKey : undefined) !== next.styleKey,
    };
  }

  function decideCarouselWheelNavigation(input) {
    if (
      !input ||
      !input.enabled ||
      input.hasModifier ||
      !input.insideMediaStage ||
      input.insideScrollableOverlay
    ) {
      return { action: 'passthrough', preventDefault: false, axis: null };
    }
    if (!input.hasNextButton && !input.hasPrevButton) {
      return { action: 'passthrough', preventDefault: false, axis: null };
    }

    const rawY = Number(input.deltaY) || 0;
    const rawX = Number(input.deltaX) || 0;
    const absY = Math.abs(rawY);
    const absX = Math.abs(rawX);
    const isHorizontal = absX > absY;

    if (isHorizontal) {
      if (absX < 2) {
        return { action: 'passthrough', preventDefault: false, axis: 'x' };
      }
      const rawSum = Number(input.horizontalDeltaSum);
      const effectiveDelta = Number.isFinite(rawSum) && rawSum !== 0 ? rawSum : rawX;
      const effectiveMag = Math.max(absX, Math.abs(effectiveDelta));
      const direction = effectiveDelta > 0 ? 'next' : 'prev';
      const canMove = direction === 'next' ? input.hasNextButton : input.hasPrevButton;
      const horizCooldownMs = Math.max(160, Number(input.horizontalCooldownMs) || 380);
      const elapsed = input.nowMs - input.lastStepAtMs;

      if (elapsed >= 0 && elapsed < horizCooldownMs) {
        if (input.lastDirection === direction && (canMove || elapsed < 300)) {
          return { action: 'absorb_cooldown', preventDefault: true, axis: 'x' };
        }
        if (!canMove) {
          return { action: 'passthrough', preventDefault: false, axis: 'x' };
        }
        return { action: 'absorb_cooldown', preventDefault: true, axis: 'x' };
      }

      if (!canMove) {
        return { action: 'passthrough', preventDefault: false, axis: 'x' };
      }

      if (effectiveMag < 16) {
        return { action: 'absorb_cooldown', preventDefault: true, axis: 'x' };
      }

      return { action: direction, preventDefault: true, axis: 'x' };
    }

    if (absY < 6) {
      return { action: 'passthrough', preventDefault: false, axis: 'y' };
    }

    const direction = rawY > 0 ? 'next' : 'prev';
    const canMove = direction === 'next' ? input.hasNextButton : input.hasPrevButton;
    const cooldownMs = Math.max(80, Number(input.cooldownMs) || 240);
    const elapsed = input.nowMs - input.lastStepAtMs;

    if (elapsed >= 0 && elapsed < cooldownMs) {
      if (input.lastDirection === direction && (canMove || elapsed < 140)) {
        return { action: 'absorb_cooldown', preventDefault: true, axis: 'y' };
      }
      if (!canMove) {
        return { action: 'passthrough', preventDefault: false, axis: 'y' };
      }
      return { action: 'absorb_cooldown', preventDefault: true, axis: 'y' };
    }

    if (!canMove) {
      return { action: 'passthrough', preventDefault: false, axis: 'y' };
    }

    return { action: direction, preventDefault: true, axis: 'y' };
  }

  function pickCarouselSlideButtonIndex(candidates, direction, containerRect, viewportWidth) {
    if (!Array.isArray(candidates) || candidates.length === 0) return -1;

    const nextLabelRe =
      /^(next|berikutnya|selanjutnya|next slide|slide berikutnya|go forward|forward|maju|right)$/i;
    const prevLabelRe =
      /^(go back|previous|prev|back|kembali|sebelumnya|previous slide|slide sebelumnya|mundur|left)$/i;
    const outerPostRe =
      /(next post|postingan berikutnya|previous post|postingan sebelumnya|close|tutup)/i;

    const isWideSplit = containerRect.width >= 680;
    const outerRightThreshold = Math.max(containerRect.right - 64, viewportWidth - 140);
    const outerLeftThreshold = Math.min(containerRect.left + 64, 140);

    let bestIdx = -1;
    let bestScore = -Infinity;

    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      if (!c || c.isOutsidePostCard) continue;

      const cleanLabel = String(c.label || '').trim();
      if (cleanLabel && outerPostRe.test(cleanLabel)) continue;

      const matchesDir =
        direction === 'next'
          ? nextLabelRe.test(cleanLabel) && !prevLabelRe.test(cleanLabel)
          : prevLabelRe.test(cleanLabel) && !nextLabelRe.test(cleanLabel);

      if (!matchesDir && !c.isChevronHint) continue;
      if (!matchesDir && c.isChevronHint) {
        const midX = containerRect.left + containerRect.width * 0.5;
        if (direction === 'next' && c.centerX < midX) continue;
        if (direction === 'prev' && c.centerX > midX) continue;
      }

      if (direction === 'next') {
        const nearViewportRight = c.centerX >= outerRightThreshold;
        if (!c.insideMediaFrame) {
          if (nearViewportRight) continue;
          if (isWideSplit && c.centerX >= containerRect.left + containerRect.width * 0.78) {
            continue;
          }
        } else if (isWideSplit && nearViewportRight) {
          continue;
        }
        const score = (c.insideMediaFrame ? 10000 : 0) + (matchesDir ? 2000 : 0) + c.centerX;
        if (score > bestScore) {
          bestScore = score;
          bestIdx = i;
        }
      } else {
        const nearViewportLeft = c.centerX <= outerLeftThreshold;
        if (!c.insideMediaFrame && nearViewportLeft && isWideSplit) continue;
        if (isWideSplit && c.centerX >= containerRect.left + containerRect.width * 0.72) {
          continue;
        }
        const score = (c.insideMediaFrame ? 10000 : 0) + (matchesDir ? 2000 : 0) - c.centerX;
        if (score > bestScore) {
          bestScore = score;
          bestIdx = i;
        }
      }
    }

    return bestIdx;
  }

  return {
    resolveDockInitialCollapsed,
    clampDockCoordinates,
    classifySavedReviewKeyEvent,
    classifyProfileReviewKeyEvent,
    pickModalNextPostButtonIndex,
    pickModalNextSlideButtonIndex,
    computePostButtonDomPatch,
    decideCarouselWheelNavigation,
    pickCarouselSlideButtonIndex,
  };
}

const sharedCarouselAndReviewEngine = createCarouselAndReviewEngine();

export const {
  resolveDockInitialCollapsed,
  clampDockCoordinates,
  classifySavedReviewKeyEvent,
  classifyProfileReviewKeyEvent,
  pickModalNextPostButtonIndex,
  pickModalNextSlideButtonIndex,
  computePostButtonDomPatch,
  decideCarouselWheelNavigation,
  pickCarouselSlideButtonIndex,
} = sharedCarouselAndReviewEngine;
