// --- Host Message Broker & Terminal Log Controller ---

document.addEventListener('DOMContentLoaded', () => {
  // Elements
  const iframeAlpha = document.getElementById('iframe-alpha');
  const iframeBeta = document.getElementById('iframe-beta');
  const originCheck = document.getElementById('origin-check');
  
  const ledTxAlpha = document.getElementById('led-tx-alpha');
  const ledRxAlpha = document.getElementById('led-rx-alpha');
  const ledTxBeta = document.getElementById('led-tx-beta');
  const ledRxBeta = document.getElementById('led-rx-beta');
  
  const logTbody = document.getElementById('log-tbody');
  const logFilter = document.getElementById('log-filter');
  const clearLogsBtn = document.getElementById('clear-logs');
  const exportLogsBtn = document.getElementById('export-logs');
  
  const detailsModal = document.getElementById('details-modal');
  const modalJson = document.getElementById('modal-json');
  const closeModalBtn = document.getElementById('close-modal');

  // Logs History State
  const logsHistory = [];
  let logIdCounter = 0;

  // --- LED Animation Helper ---
  function flashLed(ledElement) {
    if (!ledElement) return;
    ledElement.classList.add('active');
    // Clear previous timeout if exists
    if (ledElement.timeoutId) {
      clearTimeout(ledElement.timeoutId);
    }
    ledElement.timeoutId = setTimeout(() => {
      ledElement.classList.remove('active');
    }, 400); // Pulse duration 400ms
  }

  // --- Logger Helper ---
  function appendLog(sender, type, action, html, rawMessage) {
    const timestamp = new Date().toLocaleTimeString(undefined, {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    }) + '.' + String(new Date().getMilliseconds()).padStart(3, '0');

    // Calculate approximate payload size
    const payloadStr = JSON.stringify(rawMessage);
    const sizeBytes = new Blob([payloadStr]).size;
    const sizeDisplay = sizeBytes < 1024 ? `${sizeBytes} B` : `${(sizeBytes / 1024).toFixed(2)} KB`;

    const logEntry = {
      id: ++logIdCounter,
      timestamp,
      sender,
      type,
      action,
      size: sizeDisplay,
      html,
      raw: rawMessage
    };

    logsHistory.push(logEntry);
    renderLogs();
  }

  // --- Render Logs based on Filter ---
  function renderLogs() {
    const filter = logFilter.value;
    const filtered = logsHistory.filter(log => {
      if (filter === 'all') return true;
      return log.sender.toLowerCase() === filter;
    });

    if (filtered.length === 0) {
      logTbody.innerHTML = `
        <tr class="empty-row">
          <td colspan="6">No postMessage transactions registered yet. Type or format text in either editor...</td>
        </tr>
      `;
      return;
    }

    logTbody.innerHTML = '';
    // Display in reverse order (newest first)
    filtered.slice().reverse().forEach(log => {
      const tr = document.createElement('tr');
      tr.dataset.logId = log.id;
      tr.addEventListener('click', () => showLogDetails(log.id));

      const senderClass = log.sender.toLowerCase() === 'alpha' ? 'badge-alpha' : 'badge-beta';
      const actionClass = `action-${log.action.toLowerCase().substring(0, 5)}`; // bold, itali, strik, input, undo, redo

      // Clean HTML display
      const escapedHtml = log.html
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      
      tr.innerHTML = `
        <td class="timestamp-col">${log.timestamp}</td>
        <td><span class="tag-badge ${senderClass}">${log.sender.toUpperCase()}</span></td>
        <td><span class="tag-badge type-sync">${log.type}</span></td>
        <td><span class="tag-badge ${actionClass}">${log.action.toUpperCase()}</span></td>
        <td><span class="size-label">${log.size}</span></td>
        <td class="html-preview"><code>${escapedHtml || '(empty)'}</code></td>
      `;

      logTbody.appendChild(tr);
    });
  }

  // --- Modal Logic ---
  function showLogDetails(id) {
    const log = logsHistory.find(l => l.id === id);
    if (!log) return;
    
    modalJson.textContent = JSON.stringify(log.raw, null, 2);
    detailsModal.classList.add('show');
  }

  closeModalBtn.addEventListener('click', () => {
    detailsModal.classList.remove('show');
  });

  window.addEventListener('click', (e) => {
    if (e.target === detailsModal) {
      detailsModal.classList.remove('show');
    }
  });

  // --- Event Filter & Clear ---
  logFilter.addEventListener('change', renderLogs);
  
  clearLogsBtn.addEventListener('click', () => {
    logsHistory.length = 0;
    renderLogs();
  });

  exportLogsBtn.addEventListener('click', () => {
    if (logsHistory.length === 0) {
      alert('No logs to export.');
      return;
    }
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(logsHistory, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `sync_matrix_logs_${Date.now()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  });

  // --- Message Listener (Relay Broker) ---
  window.addEventListener('message', (event) => {
    // 1. Origin check if enabled
    if (originCheck.checked) {
      if (event.origin !== window.location.origin) {
        console.warn(`[Broker Warning] Rejected message from untrusted origin: ${event.origin}`);
        return;
      }
    }

    const payload = event.data;
    if (!payload || typeof payload !== 'object' || payload.type !== 'FORMAT_SYNC') {
      // Ignore unrelated messages (e.g. from Vite dev server socket)
      return;
    }

    // 2. Resolve Sender Window
    let senderId = null;
    let targetIframe = null;

    if (iframeAlpha && event.source === iframeAlpha.contentWindow) {
      senderId = 'alpha';
      targetIframe = iframeBeta;
    } else if (iframeBeta && event.source === iframeBeta.contentWindow) {
      senderId = 'beta';
      targetIframe = iframeAlpha;
    }

    if (!senderId) {
      console.warn('[Broker Warning] Message source iframe could not be resolved.', event);
      return;
    }

    // 3. Update Visual indicators
    if (senderId === 'alpha') {
      flashLed(ledTxAlpha);
      flashLed(ledRxBeta);
    } else {
      flashLed(ledTxBeta);
      flashLed(ledRxAlpha);
    }

    // 4. Log the transaction
    appendLog(senderId, payload.type, payload.action, payload.html, payload);

    // 5. Relay to other iframe
    if (targetIframe && targetIframe.contentWindow) {
      // Keep track of source inside the payload during relay
      const relayedPayload = {
        ...payload,
        relayedFrom: senderId
      };
      targetIframe.contentWindow.postMessage(relayedPayload, window.location.origin);
    }
  });

  console.log('[Broker Initialized] Ready to relay postMessage packets.');
});
