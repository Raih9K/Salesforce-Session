/**
 * Salesforce Session ID Copier - Firefox Version
 * Background Script (Event Page)
 */

// Use 'browser' namespace for Firefox, fall back to 'chrome' if needed
const api = typeof browser !== "undefined" ? browser : chrome;

/**
 * Handle extension install/update
 */
api.runtime.onInstalled.addListener(() => {
  // Clear existing menus to avoid duplicates
  api.contextMenus.removeAll(() => {
    api.contextMenus.create({
      id: "copySession",
      title: "Copy Session ID",
      contexts: ["all"],
    });
  });
});

/**
 * Main function to retrieve and copy the Salesforce session ID
 */
async function copySession(tab) {
  if (!tab || !tab.url) {
    showNotification("Error", "No active tab or URL found.");
    return;
  }

  try {
    const baseUrl = await extractBaseUrl(tab.url);
    const sessionId = await retrieveSessionId(baseUrl);

    // Construct the frontdoor link
    const sessionLink = `${baseUrl}/secur/frontdoor.jsp?sid=${sessionId}`;

    // Inject content script to copy to clipboard
    // In MV3, we use scripting.executeScript
    await api.scripting.executeScript({
      target: { tabId: tab.id },
      func: (textToCopy) => {
        try {
          const el = document.createElement("textarea");
          el.value = textToCopy;
          el.setAttribute("readonly", "");
          el.style.position = "absolute";
          el.style.left = "-9999px";
          document.body.appendChild(el);
          el.select();
          const success = document.execCommand("copy");
          document.body.removeChild(el);
          return success;
        } catch (e) {
          console.error("Copy failed", e);
          return false;
        }
      },
      args: [sessionLink],
    });

    showNotification("Success", "Salesforce session link copied to clipboard!");
  } catch (error) {
    console.error("Extension Error:", error);
    showNotification("Error", error.message || error);
  }
}

/**
 * Helper to show desktop notifications
 */
function showNotification(title, message) {
  api.notifications.create({
    type: "basic",
    iconUrl: "images/logo48.png",
    title: "Salesforce Session",
    message: message,
  });
}

/**
 * Extract the Salesforce instance URL
 */
function extractBaseUrl(url) {
  return new Promise((resolve, reject) => {
    try {
      const urlObj = new URL(url);
      const host = urlObj.hostname;

      if (host.includes(".lightning.force.com")) {
        resolve(
          `https://${host.split(".lightning.force.com")[0]}.my.salesforce.com`,
        );
      } else if (host.includes(".my.salesforce.com")) {
        resolve(
          `https://${host.split(".my.salesforce.com")[0]}.my.salesforce.com`,
        );
      } else if (host.includes(".my.salesforce-setup.com")) {
        resolve(
          `https://${host.split(".my.salesforce-setup.com")[0]}.my.salesforce.com`,
        );
      } else if (
        host.includes(".salesforce.com") ||
        host.includes(".force.com")
      ) {
        // Fallback for other salesforce domains
        resolve(`https://${host}`);
      } else {
        reject(new Error("This is not a recognized Salesforce page."));
      }
    } catch (e) {
      reject(new Error("Invalid URL."));
    }
  });
}

/**
 * Get the 'sid' cookie for the base URL
 */
function retrieveSessionId(url) {
  return new Promise((resolve, reject) => {
    // Firefox might require specific host permissions in manifest for this to work
    api.cookies.get({ url: url, name: "sid" }, (cookie) => {
      if (cookie && cookie.value) {
        // Salesforce session IDs usually need to be cleaned if they come from a cookie
        // The standard format in cookies is "OrgId!SessionHash"
        // We often just need the part after the first exclamation if it exists,
        // but keeping it as-is is usually fine for frontdoor.jsp if it's the full SID.
        // However, the original code added a "!" prefix if it split it.
        const value = cookie.value;
        if (value.includes("!")) {
          // If it already has an exclamation, it might be the full formatted SID
          // Original code logic: resolve("!" + cookie.value.split("!")[1]);
          resolve("!" + value.split("!")[1]);
        } else {
          resolve(value);
        }
      } else {
        reject(
          new Error(
            "Session cookie ('sid') not found. Please log in to Salesforce.",
          ),
        );
      }
    });
  });
}

// Event Listeners
api.action.onClicked.addListener((tab) => {
  copySession(tab);
});

api.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "copySession" && tab) {
    copySession(tab);
  }
});
