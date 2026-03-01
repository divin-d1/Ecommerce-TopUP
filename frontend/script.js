const API_URL = "http://157.173.101.159:8263";
const WS_URL = "ws://157.173.101.159:8263/ws";

// UI States
let activeTab = 'store';
let pendingPaymentProduct = null;
let currentScannedUID = null;
let currentScannedBalance = 0;

// Placeholder images for streetwear products
const productImages = [
    "https://images.pexels.com/photos/1183266/pexels-photo-1183266.jpeg?auto=compress&cs=tinysrgb&w=600",
    "https://images.pexels.com/photos/1304647/pexels-photo-1304647.jpeg?auto=compress&cs=tinysrgb&w=600",
    "https://images.pexels.com/photos/2085702/pexels-photo-2085702.jpeg?auto=compress&cs=tinysrgb&w=600",
    "https://images.pexels.com/photos/1036622/pexels-photo-1036622.jpeg?auto=compress&cs=tinysrgb&w=600",
    "https://images.pexels.com/photos/1036623/pexels-photo-1036623.jpeg?auto=compress&cs=tinysrgb&w=600",
];

// Initialize
document.addEventListener("DOMContentLoaded", () => {
    fetchProducts();
    initWebSocket();
});

// View Switching
function switchTab(tab) {
    document.querySelectorAll('.view').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.nav-links a').forEach(el => el.classList.remove('active'));

    document.getElementById(`${tab}-view`).classList.add('active');
    document.getElementById(`tab-${tab}`).classList.add('active');
    activeTab = tab;

    // Clear scanned states on switch
    clearScannedState();
}

// Fetch Products from Backend
async function fetchProducts() {
    try {
        const res = await fetch(`${API_URL}/products`);
        const data = await res.json();
        renderProducts(data.products);
    } catch (err) {
        console.error("Error fetching products:", err);
        document.getElementById('productGrid').innerHTML = '<p>Failed to load products. Ensure backend is running.</p>';
    }
}

// Render Product Grid
function renderProducts(products) {
    const grid = document.getElementById("productGrid");
    grid.innerHTML = "";

    products.forEach((p, idx) => {
        const imgUrl = productImages[idx % productImages.length];
        const card = document.createElement("div");
        card.className = "product-card";
        card.innerHTML = `
            <div class="product-img">
                <div class="new-badge">NEW</div>
                <img src="${imgUrl}" alt="${p.name}">
            </div>
            <div class="product-info">
                <div class="product-name">${p.name}</div>
                <div class="product-price">${p.price.toLocaleString()} RWF</div>
                <button class="buy-btn" onclick="openCheckout(${p.id}, '${p.name}', ${p.price}, '${imgUrl}')">PURCHASE</button>
            </div>
        `;
        grid.appendChild(card);
    });
}

// Checkout Modal Logic
function openCheckout(id, name, price, img) {
    pendingPaymentProduct = { id, name, price, img };

    // Setup Order Summary
    const summary = document.getElementById("order-summary");
    summary.innerHTML = `
        <img src="${img}" class="order-img" />
        <div class="order-details">
            <h4>${name}</h4>
            <p>Qty: 1</p>
            <p>${price.toLocaleString()} RWF</p>
        </div>
    `;

    document.getElementById("checkout-total").innerText = `${price.toLocaleString()} RWF`;

    // Reset payment states
    clearScannedState();
    document.getElementById("payment-status").innerText = "";
    document.getElementById("payment-status").className = "status-msg";

    document.getElementById("checkoutModal").classList.add("active");
}

function closeCheckout() {
    document.getElementById("checkoutModal").classList.remove("active");
    pendingPaymentProduct = null;
    clearScannedState();
}

// Clear currently scanned card globally
function clearScannedState() {
    currentScannedUID = null;
    currentScannedBalance = 0;

    // Checkout Reset
    document.getElementById("checkout-card-status").classList.remove("hidden");
    document.getElementById("checkout-balance-info").classList.add("hidden");
    document.getElementById("pay-btn").disabled = true;

    // Admin Reset
    document.getElementById("admin-uid").innerText = "TAP CARD TO SCAN";
    document.getElementById("admin-balance").innerText = "0 RWF";
    document.getElementById("topup-amount").disabled = true;
    document.getElementById("topup-amount").value = "";
    document.getElementById("topup-btn").disabled = true;
}

// Handle Card Scan (Mocked via WebSocket status event)
function handleCardScan(uid, balance) {
    currentScannedUID = uid;
    currentScannedBalance = balance;

    // Update active tab UI
    if (activeTab === 'store' && pendingPaymentProduct) {
        document.getElementById("checkout-card-status").classList.add("hidden");
        document.getElementById("checkout-balance-info").classList.remove("hidden");
        document.getElementById("checkout-uid").innerText = uid;
        document.getElementById("checkout-balance").innerText = `${balance.toLocaleString()} RWF`;

        // Check if sufficient balance
        if (balance >= pendingPaymentProduct.price) {
            document.getElementById("pay-btn").disabled = false;
            document.getElementById("payment-status").innerText = "Balance sufficient. Ready to pay.";
            document.getElementById("payment-status").className = "status-msg success";
        } else {
            document.getElementById("pay-btn").disabled = true;
            document.getElementById("payment-status").innerText = "Insufficient balance!";
            document.getElementById("payment-status").className = "status-msg error";
        }
    }
    else if (activeTab === 'wallet') {
        document.getElementById("admin-uid").innerText = uid;
        document.getElementById("admin-balance").innerText = `${balance.toLocaleString()} RWF`;
        document.getElementById("topup-amount").disabled = false;
        document.getElementById("topup-btn").disabled = false;
        document.getElementById("topup-status").innerText = "";
    }
}

// Payment Action
document.getElementById("pay-btn").addEventListener("click", async () => {
    if (!currentScannedUID || !pendingPaymentProduct) return;

    const btn = document.getElementById("pay-btn");
    btn.disabled = true;
    btn.innerText = "PROCESSING...";

    try {
        const res = await fetch(`${API_URL}/pay`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                uid: currentScannedUID,
                product_id: pendingPaymentProduct.id,
                quantity: 1
            })
        });

        const data = await res.json();

        if (data.error) {
            document.getElementById("payment-status").innerText = `Failed: ${data.error}`;
            document.getElementById("payment-status").className = "status-msg error";
            btn.disabled = false;
            btn.innerText = "CONFIRM PAYMENT";
        } else {
            document.getElementById("payment-status").innerText = "Payment Successful!";
            document.getElementById("payment-status").className = "status-msg success";

            // Pre-emptively update balance locally
            handleCardScan(data.uid, data.new_balance);

            setTimeout(() => {
                closeCheckout();
            }, 2000);
        }
    } catch (err) {
        document.getElementById("payment-status").innerText = "Network Error";
        document.getElementById("payment-status").className = "status-msg error";
        btn.disabled = false;
        btn.innerText = "CONFIRM PAYMENT";
    }
});

// Top-up Action
document.getElementById("topup-btn").addEventListener("click", async () => {
    const amountStr = document.getElementById("topup-amount").value;
    const amount = parseInt(amountStr);

    if (!currentScannedUID || !amount || amount <= 0) {
        alert("Please enter a valid amount.");
        return;
    }

    const btn = document.getElementById("topup-btn");
    btn.disabled = true;
    btn.innerText = "PROCESSING...";

    try {
        const res = await fetch(`${API_URL}/topup`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                uid: currentScannedUID,
                amount: amount
            })
        });

        const data = await res.json();

        if (data.error) {
            document.getElementById("topup-status").innerText = `Failed: ${data.error}`;
            document.getElementById("topup-status").className = "status-msg error";
        } else {
            document.getElementById("topup-status").innerText = `Success! Added ${amount} RWF`;
            document.getElementById("topup-status").className = "status-msg success";
            document.getElementById("topup-amount").value = "";

            // Pre-emptively update balance locally
            handleCardScan(data.uid, data.new_balance);
        }
    } catch (err) {
        document.getElementById("topup-status").innerText = "Network Error";
        document.getElementById("topup-status").className = "status-msg error";
    } finally {
        setTimeout(() => {
            btn.disabled = false;
            btn.innerHTML = 'ADD FUNDS <i class="ri-arrow-right-line"></i>';
        }, 1000);
    }
});

// WebSocket Implementation
function initWebSocket() {
    const ws = new WebSocket(WS_URL);

    ws.onopen = () => {
        console.log("WebSocket Connected");
        updateLedger("System", "WebSocket Connection Established", true);
    };

    ws.onmessage = (event) => {
        try {
            const payload = JSON.parse(event.data);
            const topic = payload.topic;
            const data = payload.data;

            let action = "";
            let balanceToLog = "";

            if (topic.includes("status")) {
                handleCardScan(data.uid, data.balance);
                action = "Card Detected";
                balanceToLog = `${data.balance} RWF`;
            }
            else if (topic.includes("balance")) {
                const newB = data.new_balance !== undefined ? data.new_balance : data.balance;
                if (currentScannedUID === data.uid) {
                    handleCardScan(data.uid, newB);
                }
                action = "Balance Updated";
                balanceToLog = `${newB} RWF`;
            }
            else if (topic.includes("topup")) {
                action = "Topup Processed";
                balanceToLog = `+${data.amount || '...'} RWF Check`;
            }
            else if (topic.includes("pay")) {
                action = "Payment Processed";
                balanceToLog = `-${data.amount || '...'} RWF Check`;
            }

            if (data.uid) {
                updateLedger(data.uid, `${action} / ${balanceToLog}`);
            }

        } catch (e) {
            console.error("WS Parse error", e);
        }
    };

    ws.onclose = () => {
        console.log("WebSocket Disconnected. Reconnecting in 3s...");
        setTimeout(initWebSocket, 3000);
    };
}

function updateLedger(uid, statusText, isSystem = false) {
    const tbody = document.getElementById("ledger-body");

    // Remove default placeholder if exists
    if (tbody.innerHTML.includes("Waiting")) {
        tbody.innerHTML = "";
    }

    const tr = document.createElement("tr");
    if (isSystem) {
        tr.innerHTML = `<td colspan="2" class="text-center" style="color:var(--success)">${statusText}</td>`;
    } else {
        tr.innerHTML = `
            <td style="font-family:monospace;font-weight:600">${uid}</td>
            <td>${statusText}</td>
        `;
    }

    tbody.insertBefore(tr, tbody.firstChild);

    // Keep only last 10 entries
    if (tbody.children.length > 10) {
        tbody.removeChild(tbody.lastChild);
    }
}
