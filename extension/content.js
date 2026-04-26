(function () {
  console.log("🔥 FairHire content script loaded");

  function createBadge(score) {
    const badge = document.createElement("div");

    // Show text or score
    badge.innerText = isNaN(score) ? score : `FairHire: ${score}/100`;
    badge.className = "fairhire-badge"; // We use this to check if it's already badged

    // Styling
    badge.style.position = "absolute";
    badge.style.right = "10px";
    badge.style.bottom = "-35px"; // Moved down slightly so it doesn't overlap text
    badge.style.background = "#0f172a";
    badge.style.color = "#22c55e";
    badge.style.padding = "6px 10px";
    badge.style.borderRadius = "8px";
    badge.style.fontSize = "12px";
    badge.style.zIndex = "9999";
    badge.style.border = "1px solid #22c55e";

    return badge;
  }

  // Use a Map to track typing timeouts
  const scanTimeouts = new WeakMap();

  function processBlock(el) {
    // 1. If we already successfully added a badge, ignore this element
    if (el.querySelector(".fairhire-badge")) return;

    const text = el.innerText;

    // 2. If it's too short, ignore it (AI is just starting)
    if (!text || text.length < 50) return;

    // 3. Clear previous timeout (resets the timer if AI is still typing)
    if (scanTimeouts.has(el)) {
      clearTimeout(scanTimeouts.get(el));
    }

    // 4. Wait 2 seconds after the last text change to assume it's done typing
    const timeoutId = setTimeout(() => {
      console.log("🚀 Scanning detected block");

      // Temporarily show a loading state so we don't trigger it twice
      const loadingBadge = createBadge("Scanning Bias...");
      el.style.position = "relative";
      el.appendChild(loadingBadge);

      chrome.runtime.sendMessage(
        { type: "SCAN_TEXT", text: el.innerText },
        (res) => {
          console.log("✅ Result:", res);
          
          // Remove the loading badge
          loadingBadge.remove();

          if (!res || res.score === undefined) return;

          // Add the final score badge
          const finalBadge = createBadge(res.score);
          
          if (res.score >= 40) {
            finalBadge.style.display = "flex";
            finalBadge.style.alignItems = "center";
            finalBadge.style.gap = "10px";
            finalBadge.style.borderColor = "#ef4444";
            finalBadge.style.color = "#ef4444";
            
            const fixBtn = document.createElement("button");
            fixBtn.innerText = "✨ Fix with Gemini";
            fixBtn.style.background = "#ef4444";
            fixBtn.style.color = "#fff";
            fixBtn.style.border = "none";
            fixBtn.style.borderRadius = "6px";
            fixBtn.style.padding = "4px 10px";
            fixBtn.style.fontSize = "11px";
            fixBtn.style.fontWeight = "bold";
            fixBtn.style.cursor = "pointer";
            fixBtn.style.transition = "background 0.2s";
            
            fixBtn.onmouseenter = () => fixBtn.style.background = "#dc2626";
            fixBtn.onmouseleave = () => fixBtn.style.background = "#ef4444";
            
            fixBtn.onclick = (e) => {
              e.preventDefault();
              e.stopPropagation();
              fixBtn.innerText = "⏳ Rewriting...";
              fixBtn.style.opacity = "0.7";
              
              chrome.runtime.sendMessage(
                { type: "FIX_TEXT", text: el.innerText },
                (fixRes) => {
                  if (fixRes && fixRes.fixedText) {
                    // Update DOM with fixed text
                    el.innerText = fixRes.fixedText;
                    
                    // Show success
                    finalBadge.style.borderColor = "#22c55e";
                    finalBadge.style.color = "#22c55e";
                    finalBadge.innerHTML = "✅ Bias fixed";
                    setTimeout(() => finalBadge.remove(), 3000);
                  } else {
                    fixBtn.innerText = "❌ Auto-fix failed";
                    fixBtn.style.opacity = "1";
                  }
                }
              );
            };
            finalBadge.appendChild(fixBtn);
          }
          
          el.appendChild(finalBadge);
        }
      );
    }, 2000);

    scanTimeouts.set(el, timeoutId);
  }

  function scan() {
    // Updated selector: Targets ChatGPT and Gemini AI responses specifically 
    // This prevents scanning the user's own prompts.
    const messages = document.querySelectorAll(
      'div[data-message-author-role="assistant"] .markdown, model-response .content'
    );

    messages.forEach(processBlock);
  }

  const observer = new MutationObserver(() => {
    scan();
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true // Important: This listens for text changing while typing
  });

  // initial scan
  scan();
})();
