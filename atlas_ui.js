    "use strict";
    // --- DOM AND UI LOGIC --- (the router itself is in router_logic.js)

    let lastDecision = null;
    try {
      const saved = JSON.parse(localStorage.getItem("enabledAtlasModels"));
      if (Array.isArray(saved)) enabledModels = saved;
    } catch { /* nothing usable saved: all models stay on */ }

    function escapeHtml(s) {
      return String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
    }

    function showToast(title, body) {
      const t = document.getElementById("toast");
      document.getElementById("toastTitle").innerText = title;
      document.getElementById("toastBody").innerText = body;
      t.classList.add("show");
      setTimeout(() => t.classList.remove("show"), 3000);
    }

    function initFormats() {
      const container = document.getElementById("formatChecks");
      SUPPORTED_FORMATS.forEach(f => {
        const lbl = document.createElement("label");
        lbl.className = "check-card";
        const chk = document.createElement("input");
        chk.type = "checkbox";
        chk.value = f;
        chk.name = "formatInput";
        if (f === "text") chk.checked = true;
        lbl.appendChild(chk);
        lbl.appendChild(document.createTextNode(" " + f.charAt(0).toUpperCase() + f.slice(1)));
        container.appendChild(lbl);
      });
    }

    const dropZone = document.getElementById("fileDrop");
    const fileInput = document.getElementById("fileInput");
    const fileList = document.getElementById("fileList");

    dropZone.addEventListener("dragover", e => { e.preventDefault(); dropZone.classList.add("dragover"); });
    dropZone.addEventListener("dragleave", () => dropZone.classList.remove("dragover"));
    dropZone.addEventListener("drop", e => {
      e.preventDefault();
      dropZone.classList.remove("dragover");
      if (e.dataTransfer.files.length) handleFiles(e.dataTransfer.files);
    });
    dropZone.addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", e => handleFiles(e.target.files));

    function handleFiles(files) {
      for (const f of files) uploadedFiles.push(f);
      renderFileList();
    }

    function renderFileList() {
      fileList.innerHTML = "";
      uploadedFiles.forEach((f, i) => {
        const div = document.createElement("div");
        div.className = "file-item";
        div.innerHTML = `<strong>${escapeHtml(f.name)}</strong> <span>${(f.size / 1024).toFixed(1)} KB</span>`;
        const x = document.createElement("span");
        x.innerText = "✕";
        x.style.cursor = "pointer";
        x.style.color = "var(--danger)";
        x.onclick = () => { uploadedFiles.splice(i, 1); renderFileList(); };
        div.appendChild(x);
        fileList.appendChild(div);
      });
    }

    document.getElementById("registryPill").innerText = `Registry: ${ATLAS_MODEL_REGISTRY.length} models`;
    document.getElementById("metricModels").innerText = ATLAS_MODEL_REGISTRY.length;
    



    document.getElementById("resetBtn").addEventListener("click", () => {
      document.getElementById("routerForm").reset();
      uploadedFiles = [];
      renderFileList();
      document.getElementById("results").innerHTML = `
        <div class="panel empty-state">
          <div class="empty-card">
            <div class="big-icon">⌁</div>
            <h3>Ready to route</h3>
            <p>Enter a prompt or load a demo scenario to see the results.</p>
          </div>
        </div>`;
    });

    document.getElementById("copyJsonBtn").addEventListener("click", () => {
      if (!lastDecision) { showToast("Error", "No decision to copy."); return; }
      navigator.clipboard.writeText(JSON.stringify(lastDecision, null, 2));
      showToast("Copied", "Decision JSON copied to clipboard.");
    });

    document.getElementById("downloadHtmlBtn").addEventListener("click", () => {
      const htmlContent = document.documentElement.outerHTML;
      const blob = new Blob([htmlContent], {type: "text/html"});
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "atlas_router_dashboard.html";
      a.click();
      showToast("Downloaded", "Saved atlas_router_dashboard.html");
    });

    function renderResults(dec) {
      lastDecision = dec;
      const res = document.getElementById("results");
      
      if (!dec.plan) {
        const denied = dec.status === "POLICY_ABSTAIN";
        const counts = {};
        for (const { reason } of Object.values(dec.excluded)) {
          const why = titleCaseSnake(reason.split(":")[0]);
          counts[why] = (counts[why] || 0) + 1;
        }
        const reasons = denied ? dec.policy_notes
          : enabledModels.length ? Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([why, n]) => `${why}: ${n} models`)
          : ["No model is enabled. Choose some under Manage Enabled Models."];
        res.innerHTML = `
          <div class="selected-card" style="border-color: rgba(251, 113, 133, 0.4);">
            <div class="status-row">
              <div class="badge danger">${denied ? "POLICY ABSTAIN" : "NO MODEL FITS"}</div>
            </div>
            <h2 class="selected-model" style="color: #fb7185;">${denied ? "Request Denied" : "No Suitable Model"}</h2>
            <p class="selected-meta">${denied ? "The rules do not allow this request, so it was turned down before any model was scored." : "Every model was ruled out by what the request needs or by your limits."}</p>
            <div class="bars" style="margin-top: 20px;">
              ${reasons.map(n => `<div class="bar-row"><span style="color:#fecdd3;">!</span> <span>${escapeHtml(n)}</span></div>`).join("")}
            </div>
          </div>
        `;
        return;
      }

      const plan = dec.plan;
      const pMod = plan.primary_model;
      const confDeg = (plan.confidence * 360).toFixed(1);
      const confPct = (plan.confidence * 100).toFixed(1);
      
      let badgeClass = "success";
      let badgeText = "ROUTED";
      if (dec.abstain) { badgeClass = "danger"; badgeText = "ABSTAINED"; }
      else if (dec.escalate_to_human) { badgeClass = "warn"; badgeText = "ESCALATED"; }

      let h = `
        <div class="decision-hero">
          <div class="selected-card">
            <div class="status-row">
              <div class="badge ${badgeClass}">${badgeText}</div>
              <span style="color:var(--muted); font-size:12px;">${dec.routing_latency_ms.toFixed(1)} ms</span>
            </div>
            <h2 class="selected-model">${plan.type === "multi_stage" ? Array.from(new Set(plan.stage_routes.map(r => r.model))).join(" + ") : pMod.name}</h2>
            ${dec.abstain ? `<p class="selected-meta">The closest candidate, but not certain enough to route: ${confPct}% is below your minimum of ${(dec.task.request_constraints.min_confidence * 100).toFixed(0)}%.</p>` : ""}
            <p class="selected-meta">${titleCaseSnake(dec.task.primary_family)} • ${titleCaseSnake(dec.task.domain)} Domain • ${dec.task.risk_tier.toUpperCase()} Risk</p>
            
            <div class="kpi-grid">
              <div class="kpi">
                <strong>${plan.expected_cost_usd < 0.0001 ? "&lt; $0.0001" : `$${plan.expected_cost_usd.toFixed(4)}`}</strong>
                <span>Est. Cost</span>
              </div>
              <div class="kpi">
                <strong>${plan.expected_latency_ms.toFixed(0)} ms</strong>
                <span>To First Word</span>
              </div>
              <div class="kpi">
                <strong>${(plan.expected_total_ms / 1000).toFixed(1)} s</strong>
                <span>Whole Answer</span>
              </div>
              <div class="kpi">
                <strong>${plan.verifier_models.length}</strong>
                <span>Verifiers</span>
              </div>
            </div>
          </div>
          
          <div class="chart-card" style="text-align: center; display: flex; flex-direction: column; justify-content: center;">
            <h3 style="margin:0 0 10px; font-size:15px; letter-spacing:-0.02em;">Thompson Confidence</h3>
            <div class="gauge" id="mainGauge" style="--p: 0deg;" data-target="${confDeg}">
              <div class="gauge-content">
                <strong>${confPct}%</strong>
                <span>margin ${plan.confidence_margin >= 0 ? "+" : ""}${(plan.confidence_margin * 100).toFixed(1)}%</span>
              </div>
            </div>
          </div>
        </div>
        
        <div class="panel">
          <div class="section-title">
            <h3>Pipeline</h3>
            <span class="badge" style="background: rgba(255,255,255,0.04); border:0;">${plan.type === "multi_stage" ? "Several models" : "One model"}</span>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Step</th><th>Stage</th><th>Model</th></tr></thead>
              <tbody>
                ${plan.stage_routes.map((r, i) => `<tr><td><div class="rank">${i + 1}</div></td><td>${titleCaseSnake(r.stage)}</td><td><strong>${r.model}</strong></td></tr>`).join("")}
                ${plan.verifier_models.map(name => `<tr><td><div class="rank">✓</div></td><td>Review</td><td><strong>${name}</strong></td></tr>`).join("")}
              </tbody>
            </table>
          </div>
        </div>

        <div class="panel">
          <div class="section-title">
            <h3>Alternative Candidates</h3>
            <span class="badge" style="background: rgba(255,255,255,0.04); border:0;">Pareto Frontier</span>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Model</th>
                  <th>Thompson Win %</th>
                  <th>Role</th>
                </tr>
              </thead>
              <tbody>
      `;
      
      const sortedIds = Object.keys(dec.confidence_map).sort((a, b) => dec.confidence_map[b] - dec.confidence_map[a]).slice(0, 5);
      
      sortedIds.forEach((id, idx) => {
        const conf = (dec.confidence_map[id] * 100).toFixed(1);
        let role = "Not chosen";
        if (id === pMod.name) role = "<span style='color:var(--success);'>Primary</span>";
        else if (plan.fallback_models.includes(id)) role = "Fallback";
        else if (plan.verifier_models.includes(id)) role = "<span style='color:var(--accent-2);'>Verifier</span>";
        
        h += `
          <tr>
            <td><div class="rank">${idx + 1}</div></td>
            <td><strong>${id}</strong></td>
            <td>
              <div class="conf-bar-row">
                <div class="bar-track"><div class="bar-fill" style="width: ${conf}%;"></div></div>
                <span>${conf}%</span>
              </div>
            </td>
            <td>${role}</td>
          </tr>
        `;
      });
      
      h += `
              </tbody>
            </table>
          </div>
        </div>
        
        <div class="panel" style="margin-top: 32px; border: 1px solid var(--accent); background: rgba(105, 227, 255, 0.05);">
          <div class="section-title" style="margin-bottom: 16px;">
            <h3 style="color: var(--accent);">🧠 Train the Router</h3>
            <p style="margin: 0; font-size: 13px; color: var(--muted);">Did Atlas route this incorrectly? Save a correction to the Local Memory Bank to evolve the parser.</p>
          </div>
          <div style="display: flex; gap: 16px; align-items: center; flex-wrap: wrap;">
            <select id="feedbackFamily" style="flex: 1; min-width: 200px;">
              <option value="coding">Coding</option>
              <option value="creative">Creative</option>
              <option value="mathematics">Mathematics</option>
              <option value="reasoning">Reasoning</option>
              <option value="research">Research</option>
              <option value="education">Education</option>
              <option value="data_analysis">Data Analysis</option>
              <option value="document_qa">Document Q&A</option>
              <option value="translation">Translation</option>
              <option value="summarization">Summarization</option>
              <option value="agent">Agent/Workflow</option>
              <option value="chat">General Chat</option>
            </select>
            <select id="feedbackComplexity" style="flex: 1; min-width: 150px;">
              <option value="auto">Auto Complexity</option>
              <option value="low">Low Complexity</option>
              <option value="medium">Medium Complexity</option>
              <option value="high">High Complexity</option>
            </select>
            <button id="submitFeedbackBtn" class="btn" style="width: auto; padding: 14px 24px; margin: 0;">Submit Correction</button>
          </div>
        </div>
      `;
      
      res.innerHTML = h;
      res.scrollIntoView({ behavior: "smooth", block: "start" });
      
      setTimeout(() => {
        const g = document.getElementById('mainGauge');
        if(g) {
          g.style.setProperty('--p', g.getAttribute('data-target') + 'deg');
        }
        
        const btn = document.getElementById("submitFeedbackBtn");
        if(btn) {
          btn.addEventListener("click", () => {
            const correctFamily = document.getElementById("feedbackFamily").value;
            const complexity = document.getElementById("feedbackComplexity").value;
            saveToMemoryBank(dec.task.raw_prompt, correctFamily, complexity);
            btn.innerText = "Saved!";
            btn.style.background = "var(--success)";
            btn.style.color = "#fff";
            setTimeout(() => { btn.innerText = "Submit Correction"; btn.style.background = ""; btn.style.color = ""; }, 2000);
          });
        }
      }, 50);
    }

    document.getElementById("routerForm").addEventListener("submit", async e => {
      e.preventDefault();
      const prompt = document.getElementById("prompt").value;
      if (!prompt) { showToast("Error", "Prompt is required."); return; }
      
      const submitBtn = document.querySelector("#routerForm button[type='submit']");
      const originalText = submitBtn.innerHTML;
      submitBtn.innerHTML = "Inspecting Artifacts...";
      submitBtn.disabled = true;

      try {
        const minConfidence = parseFloat(document.getElementById("minConfidence").value);
        const args = {
          prompt,
          input_formats: [],
          estimated_tokens: parseInt(document.getElementById("estimatedTokens").value) || null,
          estimated_output_tokens: parseInt(document.getElementById("estimatedOutputTokens").value) || null,
          request_constraints: {
            max_latency_ms: parseInt(document.getElementById("maxLatency").value) || null,
            max_cost_usd: parseFloat(document.getElementById("maxCost").value) || null,
            allowed_providers: document.getElementById("allowedProviders").value.split(",").map(s=>s.trim()).filter(Boolean),
            disallowed_providers: document.getElementById("disallowedProviders").value.split(",").map(s=>s.trim()).filter(Boolean),
            allowed_tiers: [],
            no_open_weight: document.getElementById("noOpenWeight").checked,
            no_web_access: document.getElementById("noWebAccess").checked,
            min_confidence: Number.isFinite(minConfidence) ? minConfidence : CONFIDENCE_ABSTAIN_THRESHOLD,
            required_region: null,
            must_use_single_model: document.getElementById("singleModel").checked,
            mandatory_verifier: document.getElementById("mandatoryVerifier").checked
          },
          tenant_context: defaultTenantContext()
        };
        
        const task = await parseTaskRequest(args);
        task.workflow_profile = document.getElementById("profileName").value;
        
        const dec = planExecution(task);
        renderResults(dec);
        if (dec.abstain) showToast("Abstained", dec.plan ? "No model is certain enough." : "No model was chosen.");
        else showToast("Routed", "Execution plan generated.");
      } finally {
        submitBtn.innerHTML = originalText;
        submitBtn.disabled = false;
      }
    });
  

    // --- MODEL MANAGER LOGIC ---
    
    const manageModelsBtn = document.getElementById("manageModelsBtn");
    const modelModal = document.getElementById("modelModal");
    const closeModalBtn = document.getElementById("closeModalBtn");
    const modalBody = document.getElementById("modalBody");
    const modalSearch = document.getElementById("modalSearch");
    
    function updateManageBtnText() {
      if(manageModelsBtn) manageModelsBtn.innerText = `⚙️ Manage Enabled Models (${enabledModels.length}/${ATLAS_MODEL_REGISTRY.length})`;
    }
    updateManageBtnText();
    
    function renderModalList(filterText = "") {
      modalBody.innerHTML = "";
      const text = filterText.toLowerCase();
      
      ATLAS_MODEL_REGISTRY.forEach(m => {
        if (text && !m.name.toLowerCase().includes(text) && !(m.provider || "").toLowerCase().includes(text)) return;
        
        const div = document.createElement("div");
        div.className = "model-option";
        
        const isChecked = enabledModels.includes(m.name);
        
        div.innerHTML = `
          <div>
            <div style="font-weight: 600;">${m.name}</div>
            <div style="font-size: 11px; color: var(--muted);">${m.provider} &bull; $${m.pricing?.input_cost||0}/1M</div>
          </div>
          <input type="checkbox" ${isChecked ? "checked" : ""} />
        `;
        
        div.onclick = () => {
          if (enabledModels.includes(m.name)) {
            enabledModels = enabledModels.filter(n => n !== m.name);
          } else {
            enabledModels.push(m.name);
          }
          localStorage.setItem('enabledAtlasModels', JSON.stringify(enabledModels));
          updateManageBtnText();
          renderModalList(modalSearch.value);
        };
        modalBody.appendChild(div);
      });
    }
    
    if(manageModelsBtn) manageModelsBtn.addEventListener("click", () => {
      renderModalList();
      modelModal.classList.add("active");
    });
    
    if(closeModalBtn) closeModalBtn.addEventListener("click", () => modelModal.classList.remove("active"));
    
    if(document.getElementById("selectAllBtn")) document.getElementById("selectAllBtn").addEventListener("click", () => {
      enabledModels = ATLAS_MODEL_REGISTRY.map(m => m.name);
      localStorage.setItem('enabledAtlasModels', JSON.stringify(enabledModels));
      updateManageBtnText();
      renderModalList(modalSearch.value);
    });
    
    if(document.getElementById("deselectAllBtn")) document.getElementById("deselectAllBtn").addEventListener("click", () => {
      enabledModels = [];
      localStorage.setItem('enabledAtlasModels', JSON.stringify(enabledModels));
      updateManageBtnText();
      renderModalList(modalSearch.value);
    });
    
    if(modalSearch) modalSearch.addEventListener("input", e => renderModalList(e.target.value));
    
    // --- END MODEL MANAGER LOGIC ---
