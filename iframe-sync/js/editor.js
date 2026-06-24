// --- Editor Iframe Logic & Synchronization Controller ---

document.addEventListener('DOMContentLoaded', () => {
  // Elements
  const canvas = document.getElementById('editor-canvas');
  const syncIndicator = document.getElementById('sync-indicator');
  const statusText = document.getElementById('status-text');
  
  const btnBold = document.getElementById('btn-bold');
  const btnItalic = document.getElementById('btn-italic');
  const btnStrikethrough = document.getElementById('btn-strikethrough');
  const btnUndo = document.getElementById('btn-undo');
  const btnRedo = document.getElementById('btn-redo');
  const btnClear = document.getElementById('btn-clear');

  // Identify Frame ID from query parameters
  const params = new URLSearchParams(window.location.search);
  const editorId = params.get('id') || 'unknown';
  document.getElementById('editor-title').textContent = `Editor ${editorId.toUpperCase()}`;

  // Synchronization State
  let isSyncing = false;

  // Custom Undo/Redo Sync History Stack
  const historyStack = ['']; // Initialize with empty state
  let historyIndex = 0;
  let undoTimeout = null;

  // --- LED Indicator Flashing ---
  function triggerFlash(mode) {
    // Mode: 'tx' (blue) or 'rx' (green)
    syncIndicator.className = 'pulse-indicator'; // Reset
    canvas.className = 'editor-canvas';
    
    // Force DOM reflow to restart keyframe animation
    void syncIndicator.offsetWidth;
    void canvas.offsetWidth;

    if (mode === 'tx') {
      syncIndicator.classList.add('sync-tx');
      canvas.classList.add('sync-flash-tx');
      statusText.textContent = 'Sending...';
    } else if (mode === 'rx') {
      syncIndicator.classList.add('sync-rx');
      canvas.classList.add('sync-flash-rx');
      statusText.textContent = 'Syncing...';
    }

    setTimeout(() => {
      syncIndicator.className = 'pulse-indicator';
      statusText.textContent = 'Synced';
    }, 500);
  }

  // --- Toolbar Button Activation State Feedback ---
  function updateToolbarButtonStates() {
    const isBold = document.queryCommandState('bold');
    const isItalic = document.queryCommandState('italic');
    const isStrikethrough = document.queryCommandState('strikeThrough');

    toggleButtonClass(btnBold, isBold);
    toggleButtonClass(btnItalic, isItalic);
    toggleButtonClass(btnStrikethrough, isStrikethrough);

    // Disable undo/redo UI buttons based on local stack boundary
    toggleButtonDisabled(btnUndo, historyIndex <= 0);
    toggleButtonDisabled(btnRedo, historyIndex >= historyStack.length - 1);
  }

  function toggleButtonClass(button, isActive) {
    if (!button) return;
    if (isActive) {
      button.classList.add('active');
    } else {
      button.classList.remove('active');
    }
  }

  function toggleButtonDisabled(button, isDisabled) {
    if (!button) return;
    button.disabled = isDisabled;
    button.style.opacity = isDisabled ? '0.4' : '1';
    button.style.cursor = isDisabled ? 'not-allowed' : 'pointer';
  }

  // --- Cursor Preservation Algorithm (Text Offset Based) ---
  function getSelectionState(container) {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;

    const range = sel.getRangeAt(0);
    // Double check that selection is nested inside editor canvas
    if (!container.contains(range.startContainer) || !container.contains(range.endContainer)) {
      return null;
    }

    // Clone range and compute offset of selection start and end
    const preSelectionRange = range.cloneRange();
    preSelectionRange.selectNodeContents(container);
    preSelectionRange.setEnd(range.startContainer, range.startOffset);
    const start = preSelectionRange.toString().length;
    const end = start + range.toString().length;

    return { start, end };
  }

  function restoreSelectionState(container, state) {
    if (!state) return;

    const sel = window.getSelection();
    if (!sel) return;

    sel.removeAllRanges();
    const range = document.createRange();

    let charCount = 0;
    let startNode = null;
    let startOffset = 0;
    let endNode = null;
    let endOffset = 0;

    // Traverse DOM to find Text Nodes at matching offsets
    function traverse(node) {
      if (node.nodeType === Node.TEXT_NODE) {
        const nextCharCount = charCount + node.length;

        if (!startNode && state.start >= charCount && state.start <= nextCharCount) {
          startNode = node;
          startOffset = state.start - charCount;
        }

        if (!endNode && state.end >= charCount && state.end <= nextCharCount) {
          endNode = node;
          endOffset = state.end - charCount;
        }

        charCount = nextCharCount;
      } else {
        for (let i = 0; i < node.childNodes.length; i++) {
          traverse(node.childNodes[i]);
          if (startNode && endNode) break;
        }
      }
    }

    traverse(container);

    // Fallbacks if node was not found (e.g. empty editor or edge offsets)
    if (!startNode) {
      startNode = container;
      startOffset = 0;
    }
    if (!endNode) {
      endNode = container;
      endOffset = 0;
    }

    try {
      range.setStart(startNode, startOffset);
      range.setEnd(endNode, endOffset);
      sel.addRange(range);
    } catch (err) {
      console.warn('[Selection Restore Warning]', err);
    }
  }

  // --- Synced Undo / Redo Manager ---
  function pushToHistory(html, force = false) {
    // Avoid double pushing identical states
    if (historyStack[historyIndex] === html) return;

    if (force) {
      // Clear redo stack branch and push new state
      historyStack.splice(historyIndex + 1);
      historyStack.push(html);
      historyIndex = historyStack.length - 1;
      updateToolbarButtonStates();
    } else {
      // Debounce typing inputs to avoid pushing every single keystroke
      if (undoTimeout) clearTimeout(undoTimeout);
      undoTimeout = setTimeout(() => {
        historyStack.splice(historyIndex + 1);
        historyStack.push(html);
        historyIndex = historyStack.length - 1;
        updateToolbarButtonStates();
      }, 400); // 400ms typing group threshold
    }
  }

  function runUndo() {
    if (historyIndex > 0) {
      historyIndex--;
      const targetHtml = historyStack[historyIndex];
      applyLocalChange(targetHtml);
      sendSync('undo', targetHtml);
    }
  }

  function runRedo() {
    if (historyIndex < historyStack.length - 1) {
      historyIndex++;
      const targetHtml = historyStack[historyIndex];
      applyLocalChange(targetHtml);
      sendSync('redo', targetHtml);
    }
  }

  function applyLocalChange(html) {
    isSyncing = true;
    const selection = getSelectionState(canvas);
    canvas.innerHTML = html;
    restoreSelectionState(canvas, selection);
    updateToolbarButtonStates();
    setTimeout(() => { isSyncing = false; }, 0);
  }

  // --- postMessage Sender ---
  function sendSync(action, forcedHtml = null) {
    if (isSyncing) return;
    
    const html = forcedHtml !== null ? forcedHtml : canvas.innerHTML;
    
    // Sync history state
    if (action !== 'undo' && action !== 'redo') {
      const forcePush = (action !== 'input'); // Force push formatting commands, debounce typing
      pushToHistory(html, forcePush);
    }

    // Post to host broker
    window.parent.postMessage({
      type: 'FORMAT_SYNC',
      action: action,
      html: html,
      sender: editorId,
      timestamp: Date.now()
    }, window.location.origin);

    triggerFlash('tx');
  }

  // --- Format Command Executor ---
  function executeFormat(command) {
    canvas.focus();
    document.execCommand(command, false, null);
    updateToolbarButtonStates();
    sendSync(command);
  }

  // --- Event Listeners for Buttons ---
  btnBold.addEventListener('click', () => executeFormat('bold'));
  btnItalic.addEventListener('click', () => executeFormat('italic'));
  btnStrikethrough.addEventListener('click', () => executeFormat('strikeThrough'));
  
  btnUndo.addEventListener('click', runUndo);
  btnRedo.addEventListener('click', runRedo);
  
  btnClear.addEventListener('click', () => {
    executeFormat('removeFormat');
    // Ensure all styles inside the selection are wiped, execCommand removeFormat leaves basic tags sometimes.
    // So we can clean up enclosing text nodes if selection is full.
  });

  // --- Keyboard & Input Listeners ---
  canvas.addEventListener('input', (e) => {
    sendSync('input');
  });

  // Sync on special formatting keys and spaces to capture history milestones
  canvas.addEventListener('keydown', (e) => {
    // Ctrl+B (Bold)
    if ((e.ctrlKey || e.metaKey) && e.key === 'b') {
      e.preventDefault();
      executeFormat('bold');
    }
    // Ctrl+I (Italic)
    if ((e.ctrlKey || e.metaKey) && e.key === 'i') {
      e.preventDefault();
      executeFormat('italic');
    }
    // Ctrl+Z (Undo)
    if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
      e.preventDefault();
      runUndo();
    }
    // Ctrl+Y (Redo)
    if ((e.ctrlKey || e.metaKey) && e.key === 'y') {
      e.preventDefault();
      runRedo();
    }
    // Space or Enter key forces instant history entry to slice undo points logically
    if (e.key === ' ' || e.key === 'Enter') {
      pushToHistory(canvas.innerHTML, true);
    }
  });

  // Keep track of cursor selections to toggle toolbar state
  document.addEventListener('selectionchange', () => {
    // Only update states if focus is inside our canvas
    if (document.activeElement === canvas) {
      updateToolbarButtonStates();
    }
  });

  // Ensure toolbar updates after clicking in canvas
  canvas.addEventListener('mouseup', updateToolbarButtonStates);
  canvas.addEventListener('keyup', updateToolbarButtonStates);

  // --- postMessage Receiver (Sync Listener) ---
  window.addEventListener('message', (event) => {
    // Reject outer origin packets if requested
    if (event.origin !== window.location.origin) {
      return;
    }

    const payload = event.data;
    if (!payload || typeof payload !== 'object' || payload.type !== 'FORMAT_SYNC') {
      return;
    }

    // Ignore if relayed back from ourselves
    if (payload.relayedFrom === editorId) {
      return;
    }

    // Flag syncing to prevent transmitting back to host
    isSyncing = true;

    // 1. Record selection offset
    const selection = getSelectionState(canvas);

    // 2. Overwrite HTML content
    canvas.innerHTML = payload.html;

    // 3. Restore selection
    restoreSelectionState(canvas, selection);

    // 4. Update local history state index dynamically
    const idx = historyStack.indexOf(payload.html);
    if (idx !== -1) {
      historyIndex = idx;
    } else {
      // Ingest the remote state into our history line
      historyStack.splice(historyIndex + 1);
      historyStack.push(payload.html);
      historyIndex = historyStack.length - 1;
    }

    // 5. Visual sync animation
    triggerFlash('rx');
    updateToolbarButtonStates();

    // 6. Asynchronously reset syncing flag
    setTimeout(() => {
      isSyncing = false;
    }, 0);
  });

  // Initial UI state setup
  updateToolbarButtonStates();
  console.log(`[Editor ${editorId.toUpperCase()} Initialized] Ready.`);
});
