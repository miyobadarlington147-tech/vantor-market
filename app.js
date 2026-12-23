
document.addEventListener("DOMContentLoaded", async () => {
  // =====================================
  // 1. SUPABASE CONNECTION
  // =====================================

  const SUPABASE_URL = window.VANTOR_SUPABASE_URL;
  const SUPABASE_KEY = window.VANTOR_SUPABASE_PUBLISHABLE_KEY;

  if (!SUPABASE_URL || !SUPABASE_KEY || !window.supabase) {
    alert("VANTOR MARKET could not connect. Please check config.js.");
    return;
  }

  const db = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
  );

  // =====================================
  // 2. GET WEBSITE ELEMENTS
  // =====================================

  const get = id => document.getElementById(id);

  const signInBtn = get("signInBtn");
  const joinBtn = get("joinBtn");
  const heroSellBtn = get("heroSellBtn");
  const listProductBtn = get("listProductBtn");

  const authDialog = get("authDialog");
  const sellerDialog = get("sellerDialog");
  const productDialog = get("productDialog");

  const authForm = get("authForm");
  const sellerForm = get("sellerForm");
  const productForm = get("productForm");

  const authMessage = get("authMessage");
  const sellerMessage = get("sellerMessage");
  const productMessage = get("productMessage");

  const productGrid = get("productGrid");
  const searchInput = get("searchInput");
  const categoryFilter = get("categoryFilter");

  let currentUser = null;
  let allProducts = [];
  let isSignUp = false;

  // =====================================
  // 3. HELPER FUNCTIONS
  // =====================================

  function showMessage(element, message, error = false) {
    if (!element) return;

    element.textContent = message;
    element.classList.toggle("error", error);
  }

  function openDialog(dialog) {
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
  }

  function closeDialog(dialog) {
    if (dialog && dialog.open) {
      dialog.close();
    }
  }

  function setButtonLoading(button, loading, normalText) {
    if (!button) return;

    button.disabled = loading;
    button.textContent = loading ? "Please wait..." : normalText;
  }

  function formatPrice(price) {
    return "K" + Number(price).toLocaleString("en-ZM", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  function cleanPhone(phone) {
    return String(phone || "").replace(/\D/g, "");
  }

  // =====================================
  // 4. UPDATE ACCOUNT BUTTONS
  // =====================================

  function updateAccountButtons() {
    if (signInBtn) {
      signInBtn.textContent = currentUser ? "Sign out" : "Sign in";
    }

    if (joinBtn) {
      joinBtn.textContent = currentUser ? "My seller account" : "Become a seller";
    }
  }

  // =====================================
  // 5. AUTHENTICATION
  // =====================================

  function resetAuthMode() {
    isSignUp = false;

    if (get("authTitle")) {
      get("authTitle").textContent = "Welcome back";
    }

    if (get("authDescription")) {
      get("authDescription").textContent =
        "Sign in to your VANTOR MARKET account.";
    }

    if (get("authSubmit")) {
      get("authSubmit").textContent = "Sign in";
    }

    if (get("authSwitch")) {
      get("authSwitch").textContent = "Don't have an account?";
    }

    if (get("switchAuthBtn")) {
      get("switchAuthBtn").textContent = "Create account";
    }
  }

  function switchAuthMode() {
    isSignUp = !isSignUp;

    if (get("authTitle")) {
      get("authTitle").textContent = isSignUp
        ? "Create your account"
        : "Welcome back";
    }

    if (get("authDescription")) {
      get("authDescription").textContent = isSignUp
        ? "Register to buy and sell on VANTOR MARKET."
        : "Sign in to your VANTOR MARKET account.";
    }

    if (get("authSubmit")) {
      get("authSubmit").textContent = isSignUp
        ? "Create account"
        : "Sign in";
    }

    if (get("authSwitch")) {
      get("authSwitch").textContent = isSignUp
        ? "Already have an account?"
        : "Don't have an account?";
    }

    if (get("switchAuthBtn")) {
      get("switchAuthBtn").textContent = isSignUp
        ? "Sign in"
        : "Create account";
    }

    showMessage(authMessage, "");
  }

  if (get("switchAuthBtn")) {
    get("switchAuthBtn").addEventListener("click", switchAuthMode);
  }

  if (authForm) {
    authForm.addEventListener("submit", async event => {
      event.preventDefault();

      const email = get("authEmail")?.value.trim();
      const password = get("authPassword")?.value;

      if (!email || !password) {
        showMessage(authMessage, "Enter your email and password.", true);
        return;
      }

      const submitButton = get("authSubmit");
      setButtonLoading(submitButton, true, isSignUp ? "Create account" : "Sign in");
      showMessage(authMessage, "");

      try {
        let result;

        if (isSignUp) {
          result = await db.auth.signUp({
            email,
            password
          });
        } else {
          result = await db.auth.signInWithPassword({
            email,
            password
          });
        }

        if (result.error) throw result.error;

        if (isSignUp && !result.data.session) {
          showMessage(
            authMessage,
            "Account created. Please check your email to confirm your account."
          );
          return;
        }

        currentUser = result.data.user;
        updateAccountButtons();

        closeDialog(authDialog);
        authForm.reset();
        resetAuthMode();

        await loadProducts();

      } catch (error) {
        showMessage(authMessage, error.message, true);
      } finally {
        setButtonLoading(
          submitButton,
          false,
          isSignUp ? "Create account" : "Sign in"
        );
      }
    });
  }

  if (signInBtn) {
    signInBtn.addEventListener("click", async () => {
      if (currentUser) {
        const { error } = await db.auth.signOut();

        if (error) {
          alert(error.message);
          return;
        }

        currentUser = null;
        updateAccountButtons();
        return;
      }

      resetAuthMode();
      showMessage(authMessage, "");
      openDialog(authDialog);
    });
  }

  // =====================================
  // 6. CHECK USER SESSION
  // =====================================

  async function checkSession() {
    const { data, error } = await db.auth.getSession();

    if (error) {
      console.error(error);
    }

    currentUser = data?.session?.user || null;
    updateAccountButtons();
  }

  db.auth.onAuthStateChange((_event, session) => {
    currentUser = session?.user || null;
    updateAccountButtons();
  });

  // =====================================
  // 7. SELLER APPLICATION
  // =====================================

  async function openSellerApplication() {
    if (!currentUser) {
      showMessage(authMessage, "Please sign in before applying to become a seller.");
      openDialog(authDialog);
      return;
    }

    const { data, error } = await db
      .from("sellers")
      .select("id,status")
      .eq("user_id", currentUser.id)
      .limit(10);

    if (error) {
      alert("Could not check your seller account: " + error.message);
      return;
    }

    if (data?.some(seller => seller.status === "approved")) {
      alert("Your seller account is already approved. You can list products.");
      openProductForm();
      return;
    }

    if (data?.some(seller => seller.status === "pending")) {
      alert("Your seller application is still awaiting approval.");
      return;
    }

    showMessage(sellerMessage, "");
    openDialog(sellerDialog);
  }

  if (joinBtn) {
    joinBtn.addEventListener("click", openSellerApplication);
  }

  if (sellerForm) {
    sellerForm.addEventListener("submit", async event => {
      event.preventDefault();

      if (!currentUser) {
        showMessage(sellerMessage, "Please sign in first.", true);
        return;
      }

      const submitButton = sellerForm.querySelector('[type="submit"]');
      setButtonLoading(submitButton, true, "Submit application");

      const seller = {
        user_id: currentUser.id,
        full_name: get("sellerName")?.value.trim(),
        business_name: get("businessName")?.value.trim(),
        seller_type: get("sellerType")?.value,
        phone: get("sellerPhone")?.value.trim(),
        whatsapp_number: get("sellerWhatsApp")?.value.trim(),
        location: get("sellerLocation")?.value.trim(),
        status: "pending"
      };

      try {
        const { data: existing, error: checkError } = await db
          .from("sellers")
          .select("id,status")
          .eq("user_id", currentUser.id)
          .limit(10);

        if (checkError) throw checkError;

        if (existing?.length) {
          const approved = existing.some(item => item.status === "approved");
          const pending = existing.some(item => item.status === "pending");

          if (approved) {
            throw new Error("You already have an approved seller account.");
          }

          if (pending) {
            throw new Error("Your seller application is already awaiting approval.");
          }
        }

        const { error } = await db
          .from("sellers")
          .insert(seller);

        if (error) throw error;

        showMessage(
          sellerMessage,
          "Application submitted successfully. Please wait for approval."
        );

        sellerForm.reset();

        setTimeout(() => closeDialog(sellerDialog), 2000);

      } catch (error) {
        showMessage(sellerMessage, error.message, true);
      } finally {
        setButtonLoading(submitButton, false, "Submit application");
      }
    });
  }

  // =====================================
  // 8. OPEN PRODUCT FORM
  // =====================================

  function openProductForm() {
    if (!currentUser) {
      showMessage(authMessage, "Please sign in before listing a product.");
      openDialog(authDialog);
      return;
    }

    showMessage(productMessage, "");
    openDialog(productDialog);
  }

  if (heroSellBtn) {
    heroSellBtn.addEventListener("click", openProductForm);
  }

  if (listProductBtn) {
    listProductBtn.addEventListener("click", openProductForm);
  }

  // =====================================
  // 9. PRODUCT IMAGE UPLOAD
  // =====================================

  async function uploadProductImage(file) {
    if (!file) return null;

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp"
    ];

    if (!allowedTypes.includes(file.type)) {
      throw new Error("Please choose a JPG, PNG or WEBP image.");
    }

    if (file.size > 5 * 1024 * 1024) {
      throw new Error("Your image must be smaller than 5 MB.");
    }

    const safeName = file.name
      .replace(/[^a-zA-Z0-9.-]/g, "-");

    const filePath =
      currentUser.id + "/" + Date.now() + "-" + safeName;

    const { error } = await db.storage
      .from("product-images")
      .upload(filePath, file, {
        cacheControl: "3600",
        upsert: false,
        contentType: file.type
      });

    if (error) throw error;

    const { data } = db.storage
      .from("product-images")
      .getPublicUrl(filePath);

    return data.publicUrl;
  }

  // =====================================
  // 10. SUBMIT PRODUCT
  // =====================================

  if (productForm) {
    productForm.addEventListener("submit", async event => {
      event.preventDefault();

      if (!currentUser) {
        showMessage(productMessage, "Please sign in first.", true);
        return;
      }

      const submitButton = productForm.querySelector('[type="submit"]');
      setButtonLoading(submitButton, true, "Submit product");
      showMessage(productMessage, "Submitting your product...");

      try {
        const { data: sellers, error: sellerError } = await db
          .from("sellers")
          .select("id,status")
          .eq("user_id", currentUser.id)
          .eq("status", "approved")
          .limit(1);

        if (sellerError) throw sellerError;

        if (!sellers?.length) {
          throw new Error(
            "Your seller account is not approved yet. Please wait for approval."
          );
        }

        const file = get("productImage")?.files?.[0] || null;

        const imageUrl = await uploadProductImage(file);

        const product = {
          seller_id: sellers[0].id,
          name: get("productName")?.value.trim(),
          description: get("productDescription")?.value.trim(),
          category: get("productCategory")?.value,
          price: Number(get("productPrice")?.value),
          image_url: imageUrl,
          status: "pending"
        };

        if (
          !product.name ||
          !product.description ||
          !product.category ||
          !Number.isFinite(product.price) ||
          product.price <= 0
        ) {
          throw new Error("Please complete all product details correctly.");
        }

        const { error } = await db
          .from("products")
          .insert(product);

        if (error) throw error;

        showMessage(
          productMessage,
          "Product submitted! It will appear after approval."
        );

        productForm.reset();

        setTimeout(() => closeDialog(productDialog), 2000);

      } catch (error) {
        showMessage(productMessage, error.message, true);
      } finally {
        setButtonLoading(submitButton, false, "Submit product");
      }
    });
  }

  // =====================================
  // 11. DISPLAY PRODUCT CARDS
  // =====================================

  function createProductCard(product) {
    const card = document.createElement("article");
    card.className = "product-card";

    if (product.image_url) {
      const image = document.createElement("img");
      image.src = product.image_url;
      image.alt = product.name || "Product";
      image.className = "product-image";
      image.loading = "lazy";

      image.onerror = () => {
        image.remove();
        const placeholder = document.createElement("div");
        placeholder.className = "product-placeholder";
        placeholder.textContent = "V";
        card.prepend(placeholder);
      };

      card.appendChild(image);
    } else {
      const placeholder = document.createElement("div");
      placeholder.className = "product-placeholder";
      placeholder.textContent = "V";
      card.appendChild(placeholder);
    }

    const info = document.createElement("div");
    info.className = "product-info";

    const name = document.createElement("h3");
    name.textContent = product.name || "Unnamed product";

    const description = document.createElement("p");
    description.textContent = product.description || "";

    const meta = document.createElement("div");
    meta.className = "product-meta";

    const price = document.createElement("span");
    price.className = "price";
    price.textContent = formatPrice(product.price);

    const category = document.createElement("span");
    category.textContent = product.category || "";

    meta.append(price, category);

    const sellerName = document.createElement("div");
    sellerName.className = "seller-name";
    sellerName.textContent =
      product.sellers?.business_name ||
      product.sellers?.full_name ||
      "VANTOR MARKET seller";

    info.append(name, description, meta, sellerName);

    const phone = cleanPhone(product.sellers?.whatsapp_number);

    if (phone) {
      const contact = document.createElement("a");
      contact.className = "btn whatsapp-link";
      contact.href = "https://wa.me/" + phone;
      contact.target = "_blank";
      contact.rel = "noopener noreferrer";
      contact.textContent = "Contact seller";
      info.appendChild(contact);
    }

    card.appendChild(info);

    return card;
  }

  // =====================================
  // 12. LOAD APPROVED PRODUCTS
  // =====================================

  async function loadProducts() {
    if (!productGrid) return;

    productGrid.textContent = "Loading products...";

    const { data, error } = await db
      .from("products")
      .select(`
        id,
        name,
        description,
        category,
        price,
        image_url,
        created_at,
        sellers (
          full_name,
          business_name,
          whatsapp_number,
          status
        )
      `)
      .eq("status", "approved")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Product loading error:", error);

      productGrid.textContent =
        "Products could not be loaded. Please refresh the page.";

      return;
    }

    allProducts = (data || []).filter(product =>
      !product.sellers || product.sellers.status === "approved"
    );

    displayProducts();
  }

  // =====================================
  // 13. SEARCH AND FILTER PRODUCTS
  // =====================================

  function displayProducts() {
    if (!productGrid) return;

    const search = searchInput?.value.trim().toLowerCase() || "";
    const category = categoryFilter?.value || "";

    const filtered = allProducts.filter(product => {
      const matchesSearch =
        (product.name || "").toLowerCase().includes(search) ||
        (product.description || "").toLowerCase().includes(search) ||
        (product.category || "").toLowerCase().includes(search);

      const matchesCategory =
        !category || product.category === category;

      return matchesSearch && matchesCategory;
    });

    productGrid.replaceChildren();

    if (!filtered.length) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = allProducts.length
        ? "No products match your search."
        : "No approved products yet. Check back soon.";

      productGrid.appendChild(empty);
      return;
    }

    filtered.forEach(product => {
      productGrid.appendChild(createProductCard(product));
    });
  }

  if (searchInput) {
    searchInput.addEventListener("input", displayProducts);
  }

  if (categoryFilter) {
    categoryFilter.addEventListener("change", displayProducts);
  }

  // =====================================
  // 14. CLOSE DIALOG BUTTONS
  // =====================================

  document.querySelectorAll(".dialog-close button").forEach(button => {
    button.addEventListener("click", () => {
      const dialog = button.closest("dialog");
      closeDialog(dialog);
    });
  });

  document.querySelectorAll("dialog").forEach(dialog => {
    dialog.addEventListener("click", event => {
      if (event.target === dialog) {
        closeDialog(dialog);
      }
    });
  });

  // =====================================
  // 15. FOOTER YEAR
  // =====================================

  if (get("year")) {
    get("year").textContent = new Date().getFullYear();
  }

  // =====================================
  // 16. START WEBSITE
  // =====================================

  await checkSession();
  updateAccountButtons();
  await loadProducts();

  console.log("VANTOR MARKET is ready.");
});
