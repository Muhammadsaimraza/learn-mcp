import React from "react";

export interface TaskStatusProps {
  taskId: string;
  status: "working" | "input_required" | "completed" | "failed" | "cancelled" | "not_found";
  progressPercent: number;
  progressMessage: string | null;
  inputRequiredSchema: any | null;
  result: any | null;
  errorMessage: string | null;
}

export class TaskStatusApp {
  static container: HTMLElement | null = null;
  static root: any = null;

  static mount(container: HTMLElement) {
    this.container = container;
    container.innerHTML = ""; // Clear
    this.render({} as any);
  }

  static render(props: TaskStatusProps) {
    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Task Status</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, sans-serif; margin: 0; padding: 16px; color: #1f2937; }
    .container { max-width: 640px; }
    .header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 12px; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; }
    .badge-working { background: #dbeafe; color: #1e40af; }
    .badge-input-required { background: #fef3c7; color: #92400e; }
    .badge-completed { background: #d1fae5; color: #065f46; }
    .badge-failed { background: #fee2e2; color: #991b1b; }
    .badge-cancelled { background: #e5e7eb; color: #4b5563; }
    .progress { width: 100%; height: 24px; background: #e5e7eb; border-radius: 12px; overflow: hidden; margin: 8px 0 16px; }
    .progress-bar { height: 100%; width: 0%; background: #2563eb; transition: width 0.3s ease; }
    .progress-text { font-size: 12px; color: #6b7280; margin-bottom: 8px; }
    .card { border: 1px solid #e5e7eb; border-radius: 8px; padding: 16px; margin-bottom: 16px; }
    .card h3 { margin: 0 0 12px 0; font-size: 16px; color: #111827; }
    .row { display: flex; justify-content: space-between; margin-bottom: 8px; font-size: 14px; }
    .label { color: #6b7280; }
    .value { font-weight: 500; }
    .error { color: #dc2626; font-size: 13px; margin-bottom: 12px; }
    .actions { display: flex; gap: 8px; margin-top: 12px; }
    button { padding: 8px 16px; border: 1px solid #cbd5e1; border-radius: 6px; background: white; color: #1f2937; cursor: pointer; font-size: 14px; }
    button:hover:not(:disabled) { border-color: #2563eb; color: #2563eb; }
    button:disabled { opacity: 0.5; cursor: not-allowed; }
    button.cancel { border-color: #dc2626; color: #dc2626; }
    button.cancel:hover:not(:disabled) { border-color: #991b1b; color: #991b1b; }
    button.primary { border: none; background: #2563eb; color: white; }
    button.primary:hover:not(:disabled) { background: #1d4ed8; }
    .confirmation { background: #fef3c7; border: 1px solid #f59e0b; border-radius: 8px; padding: 16px; margin: 16px 0; }
    .confirmation h3 { margin: 0 0 12px 0; font-size: 16px; color: #92400e; }
    .confirmation p { margin: 0 0 16px 0; color: #78350f; font-size: 14px; }
    .confirmation-actions { display: flex; gap: 8px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { padding: 8px; border: 1px solid #e5e7eb; text-align: left; }
    th { background: #f9fafb; font-weight: 600; }
    .compact { margin-top: 16px; }
    .spinner { width: 20px; height: 20px; border: 3px solid #e5e7eb; border-top-color: #2563eb; border-radius: 50%; animation: spin 0.8s linear infinite; display: inline-block; margin-right: 8px; vertical-align: middle; }
    @keyframes spin { to { transform: rotate(360deg); } }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <span id="task-title">Task Status</span>
      <span id="badge" class="badge badge-working">working</span>
    </div>
    <div class="progress-text">Progress: <span id="progress-text">0%</span></div>
    <div class="progress">
      <div id="progress-bar" class="progress-bar"></div>
    </div>
    <div id="progress-message"></div>

    <div id="error-box"></div>

    <div id="confirmation-box"></div>

    <div id="actions-box">
      <div class="actions">
        <button id="cancel-btn" class="cancel">Cancel</button>
      </div>
    </div>

    <div id="result-box"></div>
  </div>

  <script>
    // Receive task status data from the MCP host
    window.addEventListener('message', (event) => {
      const data = event.data;
      if (!data) return;

      // MCP Apps JSON-RPC protocol
      if (data.jsonrpc === '2.0') {
        if (data.method === 'ui/notifications/tool-result' && data.params?.resource === 'ui://task-status') {
          renderTaskStatus(data.params.structuredContent || data.params.result);
        }
      }
      // Legacy mcp:widget:data postMessage
      else if (data.type === 'mcp:widget:data' && data.resource === 'ui://task-status') {
        renderTaskStatus(data.payload);
      }
    });

    // Also render initial data if already present (set by server)
    if (window.__TASK_STATUS_DATA__) {
      renderTaskStatus(window.__TASK_STATUS_DATA__);
      delete window.__TASK_STATUS_DATA__;
    }

    function renderTaskStatus(result) {
      const status = result?.status || 'working';
      const progressPercent = result?.progressPercent ?? result?.progress_percent ?? 0;
      const progressMessage = result?.progressMessage ?? result?.progress_message ?? '';
      const inputRequiredSchema = result?.inputRequiredSchema;
      const taskResult = result?.result;
      const errorMessage = result?.errorMessage;
      const taskId = result?.taskId || '';

      // Update UI
      document.getElementById('task-title').textContent = 'Task Status - ' + taskId;
      document.getElementById('progress-text').textContent = progressPercent + '%';
      document.getElementById('progress-bar').style.width = progressPercent + '%';

      const badge = document.getElementById('badge');
      badge.className = 'badge';
      badge.textContent = status;
      badge.classList.add('badge-' + status);

      const msgEl = document.getElementById('progress-message');
      if (progressMessage) {
        msgEl.textContent = progressMessage;
      } else {
        msgEl.textContent = '';
      }

      // Error
      const errorBox = document.getElementById('error-box');
      if (errorMessage) {
        errorBox.innerHTML = '<div class="error">' + escapeHtml(errorMessage) + '</div>';
      } else {
        errorBox.innerHTML = '';
      }

      // Confirmation (input_required)
      const confirmBox = document.getElementById('confirmation-box');
      if (status === 'input_required' && inputRequiredSchema) {
        const promptText = inputRequiredSchema.properties?.approved?.description || 'Please confirm to proceed.';
        confirmBox.innerHTML = \`
          <div class="confirmation">
            <h3>Confirmation Required</h3>
            <p>\${escapeHtml(promptText)}</p>
            <div class="confirmation-actions">
              <button id="confirm-yes" class="primary">Yes, proceed</button>
              <button id="confirm-no" class="cancel">No, cancel</button>
            </div>
          </div>
        \`;
        document.getElementById('confirm-yes').onclick = () => {
          window.parent.postMessage({
            type: 'mcp:tool-call',
            tool: 'tasks/update',
            arguments: {
              taskId: taskId,
              approved: true,
              userId: 'current-user',
            },
          }, '*');
        };
        document.getElementById('confirm-no').onclick = () => {
          window.parent.postMessage({
            type: 'mcp:tool-call',
            tool: 'tasks/update',
            arguments: {
              taskId: taskId,
              approved: false,
              userId: 'current-user',
            },
          }, '*');
        };
      } else {
        confirmBox.innerHTML = '';
      }

      // Cancel button
      const cancelBtn = document.getElementById('cancel-btn');
      cancelBtn.onclick = () => {
        window.parent.postMessage({
          type: 'mcp:tool-call',
          tool: 'tasks/cancel',
          arguments: {
            taskId: taskId,
          },
        }, '*');
      };
      cancelBtn.disabled = status !== 'working' && status !== 'input_required';

      // Result
      const resultBox = document.getElementById('result-box');
      if (status === 'completed' && taskResult) {
        const resultStr = typeof taskResult === 'string' ? taskResult : JSON.stringify(taskResult, null, 2);
        resultBox.innerHTML = \`
          <div class="card">
            <h3>Report Result</h3>
            <pre style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:6px;padding:12px;overflow:auto;">\${escapeHtml(resultStr)}</pre>
          </div>
        \`;
      } else {
        resultBox.innerHTML = '';
      }
    }

    function escapeHtml(text) {
      if (!text) return '';
      const div = document.createElement('div');
      div.textContent = text;
      return div.innerHTML;
    }
  </script>
</body>
</html>`;
    container.innerHTML = html;
  }
}