import { useLayoutEffect, useRef, type FocusEvent } from 'react';
import {
  controlIds,
  initialState,
  regionIds,
  type ControlId,
  type PagePosition,
  type RegionId,
} from '@stateflow/statesync-sdk';
import { capturePaused, finishRecovery, update, useSession } from './session';

export function captureFocus(event: FocusEvent) {
  if (!(event.target instanceof HTMLElement)) return;
  const id = event.target.dataset.workspaceControl as ControlId | undefined;
  if (
    id &&
    controlIds.includes(id) &&
    useSession.getState().state.focusedControl !== id
  ) {
    update({ focusedControl: id });
  }
}

function capturePagePosition(): PagePosition {
  if (window.scrollY <= 0) return initialState.pagePosition;
  let anchor: PagePosition = initialState.pagePosition;
  let top = -Infinity;
  for (const panel of document.querySelectorAll<HTMLElement>(
    '[data-workspace-region]',
  )) {
    const region = panel.dataset.workspaceRegion as RegionId;
    const rect = panel.getBoundingClientRect();
    if (
      regionIds.includes(region) &&
      rect.height > 0 &&
      rect.top <= 1 &&
      rect.top > top
    ) {
      top = rect.top;
      anchor = {
        region,
        progress: Math.max(0, Math.min(1, -top / rect.height)),
      };
    }
  }
  return anchor;
}

export function useWorkspaceContext() {
  const view = useSession((session) => session.state.view);
  const step = useSession((session) => session.state.step);
  const restoring = useSession((session) => session.status === 'restoring');
  const previous = useRef({ view, step });
  const scrollAfterRestore = useRef(window.scrollY);

  useLayoutEffect(() => {
    const pageChanged = previous.current.view !== view;
    const stepChanged = previous.current.step !== step;
    previous.current = { view, step };
    if (!restoring && !pageChanged && !stepChanged) return;

    const { editor, focusedControl, pagePosition } =
      useSession.getState().state;
    const draft = document.querySelector<HTMLTextAreaElement>(
      '[data-workspace-control="draft-content"]',
    );
    if (draft) {
      draft.setSelectionRange(editor.start, editor.end, editor.direction);
      draft.scrollTop =
        editor.scrollProgress === null
          ? editor.scroll
          : Math.round(
              editor.scrollProgress * (draft.scrollHeight - draft.clientHeight),
            );
    }
    if (restoring) {
      if (focusedControl) {
        document
          .querySelector<HTMLElement>(
            '[data-workspace-control="' + focusedControl + '"]',
          )
          ?.focus({ preventScroll: true });
      }
      const panel = pagePosition.region
        ? document.querySelector<HTMLElement>(
            '[data-workspace-region="' + pagePosition.region + '"]',
          )
        : null;
      const rect = panel?.getBoundingClientRect();
      window.scrollTo({
        top: rect
          ? window.scrollY + rect.top + rect.height * pagePosition.progress
          : 0,
      });
      scrollAfterRestore.current = window.scrollY;
      finishRecovery('Restored interaction context');
    } else if (pageChanged) {
      window.scrollTo({ top: 0 });
      scrollAfterRestore.current = window.scrollY;
    }
  }, [restoring, step, view]);

  useLayoutEffect(() => {
    window.history.scrollRestoration = 'manual';
    let frame = 0;
    function capture() {
      frame = 0;
      const { state, status } = useSession.getState();
      if (
        capturePaused(status) ||
        window.scrollY === scrollAfterRestore.current
      )
        return;
      scrollAfterRestore.current = window.scrollY;
      const position = capturePagePosition();
      if (
        position.region !== state.pagePosition.region ||
        position.progress !== state.pagePosition.progress
      ) {
        update({ pagePosition: position });
      }
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(capture);
    }
    window.addEventListener('scroll', schedule, { passive: true });
    return () => {
      window.removeEventListener('scroll', schedule);
      cancelAnimationFrame(frame);
    };
  }, []);
}
