import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ShoppingBag, Search, Plus, Minus, X, ArrowRight, Leaf,
  Clock, MapPin, CheckCircle2, Utensils, ShoppingBasket,
  LogIn, LogOut, RefreshCw, ClipboardList,
  PackageCheck, CircleAlert, Eye, EyeOff
} from "lucide-react";
import { supabase } from "./lib/supabase";
import "./App.css";

const money = (amount) =>
  `₹${Number(amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

function localDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const fallbackImage =
  "https://images.unsplash.com/photo-1563379091339-03246963d96c?w=800";

const categoryImages = {
  "Non-Veg": fallbackImage,
  Veg: "https://images.unsplash.com/photo-1589302168068-964664d93dc0?w=800"
};

const statuses = [
  "pending", "accepted", "preparing", "ready", "completed", "rejected"
];

const pickupTimeOptions = Array.from({ length: 22 }, (_, index) => {
  const totalMinutes = 13 * 60 + index * 30;
  const hour24 = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const hour12 = hour24 % 12 || 12;
  const period = hour24 >= 12 ? "PM" : "AM";

  return {
    value: `${String(hour24).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`,
    label: `${hour12}:${String(minutes).padStart(2, "0")} ${period}`
  };
});

function formatPickupTime(time) {
  const [hourText, minuteText] = String(time || "").slice(0, 5).split(":");
  const hour = Number(hourText);

  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return time;

  return `${hour % 12 || 12}:${minuteText} ${hour >= 12 ? "PM" : "AM"}`;
}
const statusLabels = {
  pending: "Pending",
  accepted: "Accepted",
  preparing: "Preparing",
  ready: "Ready",
  completed: "Completed",
  rejected: "Rejected"
};

const categories = ["All", "Non-Veg", "Veg"];

function mapMenuItem(row) {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    price: Number(row.price),
    description: row.description || "Freshly prepared in our kitchen.",
    image: row.image_url || categoryImages[row.category] || fallbackImage,
    popular: Boolean(row.is_popular)
  };
}

function App() {
  const isAdmin = window.location.pathname.startsWith("/admin");
  return isAdmin ? <AdminApp /> : <Storefront />;
}

function Storefront() {
  const [menuItems, setMenuItems] = useState([]);
  const [menuLoading, setMenuLoading] = useState(true);
  const [menuError, setMenuError] = useState("");
  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [orderResult, setOrderResult] = useState(null);
  const [orderError, setOrderError] = useState("");
  const [customer, setCustomer] = useState({
    name: "", phone: "", date: "", time: "", instructions: "",
    payment: "cash"
  });

  const loadMenu = useCallback(async () => {
    setMenuLoading(true);
    setMenuError("");

    const { data, error } = await supabase
      .from("menu_items")
      .select("id,name,category,description,price,image_url,is_available,is_popular")
      .eq("is_available", true)
      .order("category")
      .order("name");

    if (error) {
      setMenuError(error.message);
      setMenuItems([]);
    } else {
      setMenuItems((data || []).map(mapMenuItem));
    }
    setMenuLoading(false);
  }, []);

  useEffect(() => {
    let active = true;

    Promise.resolve().then(() => {
      if (active) loadMenu();
    });

    return () => {
      active = false;
    };
  }, [loadMenu]);

  const filteredItems = useMemo(() => menuItems.filter(item => {
    const matchesCategory =
      category === "All" || item.category === category;
    const matchesSearch =
      item.name.toLowerCase().includes(search.toLowerCase());
    return matchesCategory && matchesSearch;
  }), [menuItems, category, search]);

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const total = cart.reduce(
    (sum, item) => sum + item.price * item.quantity, 0
  );

  function addItem(item) {
    setCart(current => {
      const found = current.find(entry => entry.id === item.id);
      if (found) {
        if (found.quantity >= 20) return current;
        return current.map(entry => entry.id === item.id
          ? { ...entry, quantity: entry.quantity + 1 } : entry);
      }
      return [...current, { ...item, quantity: 1 }];
    });
  }

  function changeQuantity(id, amount) {
    setCart(current => current
      .map(item => item.id === id
        ? { ...item, quantity: item.quantity + amount } : item)
      .filter(item => item.quantity > 0));
  }

  const today = new Date().toLocaleDateString("en-CA");

  async function placeOrder(event) {
    event.preventDefault();
    setOrderError("");

    if (!cart.length) {
      setOrderError("Your cart is empty.");
      return;
    }

    if (!/^[6-9][0-9]{9}$/.test(customer.phone)) {
      setOrderError("Enter a valid 10-digit Indian mobile number.");
      return;
    }

    if (customer.time < "13:00" || customer.time > "23:30") {
      setOrderError("Pickup time must be between 1:00 PM and 11:30 PM.");
      return;
    }

    setSubmitting(true);

    const items = cart.map(item => ({
      menu_item_id: item.id,
      quantity: item.quantity
    }));

    const { data, error } = await supabase.rpc("place_order", {
      p_customer_name: customer.name.trim(),
      p_customer_phone: customer.phone.trim(),
      p_pickup_date: customer.date,
      p_pickup_time: customer.time,
      p_payment_method: customer.payment,
      p_special_instructions: customer.instructions.trim(),
      p_items: items
    });

    setSubmitting(false);

    if (error) {
      setOrderError(error.message || "Unable to place your order.");
      return;
    }

    if (!data?.success) {
      setOrderError("The kitchen did not confirm this order. Please try again.");
      return;
    }

    setOrderResult(data);
    setCart([]);
    setCustomer({
      name: "", phone: "", date: "", time: "", instructions: "",
      payment: "cash"
    });
  }

  return (
    <div className="app-shell">
      <div className="announcement">
        <Leaf size={14} /> Freshly prepared, made with love.
        <span>Pickup orders only · 1 PM – 11:30 PM</span>
      </div>

      <header className="navbar">
        <a href="#home" className="brand">
          <div className="brand-icon"><Utensils size={22} /></div>
          <div>
            <strong>Organic <span>Biriyani</span> Bites</strong>
            <small>FRESHNESS IN EVERY BITE</small>
          </div>
        </a>
        <nav>
          <a href="#home">Home</a>
          <a href="#menu">Our Menu</a>
          <a href="#about">Our Story</a>
        </nav>
        <div className="nav-actions">
          <a href="/admin" className="admin-link">Kitchen login</a>
          <button className="cart-button" onClick={() => setCartOpen(true)}>
            <ShoppingBag size={18} />
            <span className="cart-label">Your Cart</span>
            <span className="cart-count">{cartCount}</span>
          </button>
        </div>
      </header>

      <main>
        <section className="hero" id="home">
          <div className="hero-copy">
            <div className="eyebrow"><span /> GOOD FOOD, GOOD MOOD</div>
            <h1>Made with love.<br /><em>Served with soul.</em></h1>
            <p>Discover authentic flavours, aromatic biryani and food that feels like home.</p>
            <a href="#menu" className="primary-button">
              Explore our menu <ArrowRight size={17} />
            </a>
            <div className="hero-note">
              <div className="note-icon"><Clock size={19} /></div>
              <div>
                <strong>Made fresh for you</strong>
                <small>Choose a pickup time from 1 PM to 11:30 PM</small>
              </div>
            </div>
          </div>
          <div className="hero-image">
            <img src={fallbackImage} alt="Aromatic biryani" />
            <div className="image-tag"><Leaf size={15} /> A LITTLE TASTE OF HAPPINESS</div>
          </div>
          <div className="hero-decoration">BIRYANI · FLAVOUR · LOVE</div>
        </section>

        <section className="menu-section" id="menu">
          <div className="section-heading">
            <div>
              <div className="eyebrow">FROM OUR KITCHEN</div>
              <h2>Explore our <em>menu.</em></h2>
              <p>Something delicious is waiting for you.</p>
            </div>
            <div className="menu-search">
              <Search size={18} />
              <input value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Find your favourite..." />
            </div>
          </div>

          <div className="category-list">
            {categories.map(item => (
              <button key={item}
                className={category === item ? "category active" : "category"}
                onClick={() => setCategory(item)}>
                {item}
              </button>
            ))}
          </div>

          {menuLoading ? (
            <div className="menu-message"><RefreshCw className="spin" /> Loading today's menu...</div>
          ) : menuError ? (
            <div className="menu-message error">
              <CircleAlert /> Unable to load menu: {menuError}
              <button className="category" onClick={loadMenu}>Retry</button>
            </div>
          ) : (
            <div className="food-grid">
              {filteredItems.map(item => {
                const quantity =
                  cart.find(entry => entry.id === item.id)?.quantity || 0;
                return (
                  <article className="food-card" key={item.id}>
                    <div className="food-image">
                      <img src={item.image} alt={item.name} loading="lazy" />
                      {item.popular && <span className="popular-tag">CUSTOMER FAVOURITE</span>}
                      {quantity > 0 && <span className="in-cart-tag">{quantity} in cart</span>}
                    </div>
                    <div className="food-info">
                      <div className="food-category">{item.category}</div>
                      <h3>{item.name}</h3>
                      <p>{item.description}</p>
                      <div className="food-bottom">
                        <strong>{money(item.price)}</strong>
                        <button className="add-button" onClick={() => addItem(item)}>
                          <Plus size={16} /> Add
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
              {filteredItems.length === 0 && (
                <div className="empty-results">
                  No dishes found. Try another search.
                </div>
              )}
            </div>
          )}
        </section>

        <section className="about-section" id="about">
          <div className="about-icon"><Leaf size={28} /></div>
          <div>
            <div className="eyebrow">A LITTLE ABOUT US</div>
            <h2>Good food brings <em>people together.</em></h2>
            <p>At Organic Biriyani Bites, every meal is an opportunity to share flavour, warmth and happiness.</p>
          </div>
          <div className="pickup-info">
            <MapPin size={20} />
            <span><strong>Easy pickup</strong><small>Order ahead, collect fresh.</small></span>
          </div>
        </section>
      </main>

      <footer>
        <div className="brand footer-brand">
          <div className="brand-icon"><Utensils size={20}/></div>
          <strong>Organic Biriyani Bites</strong>
        </div>
        <span>Made with love, served fresh.</span>
        <span>© 2026 Organic Biriyani Bites</span>
      </footer>

      {cartOpen && (
        <div className="overlay" onMouseDown={e => {
          if (e.target === e.currentTarget) setCartOpen(false);
        }}>
          <aside className="cart-drawer">
            <div className="drawer-heading">
              <div><div className="eyebrow">YOUR SELECTION</div><h2>Your cart</h2></div>
              <button className="icon-button" onClick={() => setCartOpen(false)}><X /></button>
            </div>
            {cart.length === 0 ? (
              <div className="empty-cart">
                <ShoppingBasket size={42}/><h3>Your cart is empty</h3>
                <p>Explore our menu and add something delicious.</p>
              </div>
            ) : (
              <>
                <div className="cart-items">
                  {cart.map(item => (
                    <div className="cart-item" key={item.id}>
                      <img src={item.image} alt={item.name}/>
                      <div className="cart-item-info">
                        <strong>{item.name}</strong><span>{money(item.price)}</span>
                        <div className="quantity-control">
                          <button onClick={() => changeQuantity(item.id, -1)}><Minus size={13}/></button>
                          {item.quantity}
                          <button onClick={() => changeQuantity(item.id, 1)}><Plus size={13}/></button>
                        </div>
                      </div>
                      <strong>{money(item.price * item.quantity)}</strong>
                    </div>
                  ))}
                </div>
                <div className="cart-summary">
                  <div><span>Subtotal</span><strong>{money(total)}</strong></div>
                  <div><span>Pickup</span><strong>Free</strong></div>
                  <div className="total-line"><span>Total</span><strong>{money(total)}</strong></div>
                  <button className="primary-button full-button" onClick={() => {
                    setCartOpen(false);
                    setCheckoutOpen(true);
                    setOrderResult(null);
                    setOrderError("");
                  }}>Continue to checkout <ArrowRight size={17}/></button>
                </div>
              </>
            )}
          </aside>
        </div>
      )}

      {checkoutOpen && (
        <div className="overlay" onMouseDown={e => {
          if (e.target === e.currentTarget && !submitting) setCheckoutOpen(false);
        }}>
          <section className="checkout-modal">
            <div className="drawer-heading">
              <div><div className="eyebrow">ALMOST THERE</div><h2>Pickup details</h2></div>
              <button className="icon-button" onClick={() => setCheckoutOpen(false)}><X /></button>
            </div>

            {orderResult ? (
              <div className="success-state">
                <CheckCircle2 size={55}/>
                <h2>Order received!</h2>
                <p>Your order has been sent to the kitchen.</p>
                <div className="order-confirmation">
                  <span>Order number</span>
                  <strong>{orderResult.order_number}</strong>
                  <span>Total</span>
                  <strong>{money(orderResult.total_amount)}</strong>
                </div>
                <p>Please remember your order number when collecting your food.</p>
                <button className="primary-button" onClick={() => {
                  setOrderResult(null);
                  setCheckoutOpen(false);
                }}>Back to menu</button>
              </div>
            ) : (
              <form onSubmit={placeOrder}>
                <label>Full name<input required minLength="2" maxLength="100"
                  value={customer.name}
                  onChange={e => setCustomer({...customer, name:e.target.value})}
                  placeholder="Your name"/></label>
                <label>Phone number<input required type="tel"
                  pattern="[6-9][0-9]{9}" maxLength="10"
                  value={customer.phone}
                  onChange={e => setCustomer({...customer, phone:e.target.value})}
                  placeholder="10-digit mobile number"/></label>
                <div className="form-row">
                  <label>Pickup date<input required type="date" min={today}
                    value={customer.date}
                    onChange={e => setCustomer({...customer,date:e.target.value})}/></label>
                  <label>Pickup time<select required
                    value={customer.time}
                    onChange={e => setCustomer({...customer,time:e.target.value})}>
                    <option value="">Select pickup time</option>
                    {pickupTimeOptions.map(option => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select></label>
                </div>
                <label>Special instructions <textarea
                  value={customer.instructions}
                  onChange={e => setCustomer({...customer,instructions:e.target.value})}
                  placeholder="Any preferences or requests?"/></label>
                <label>Payment method<select value={customer.payment}
                  onChange={e => setCustomer({...customer,payment:e.target.value})}>
                  <option value="cash">Cash at pickup</option>
                  <option value="upi">UPI at pickup</option>
                </select></label>

                {orderError && <div className="form-error">{orderError}</div>}

                <div className="checkout-total">
                  <span>Order total</span><strong>{money(total)}</strong>
                </div>
                <button type="submit" disabled={submitting}
                  className="primary-button full-button">
                  {submitting ? "Submitting order..." : "Place order"}
                  {!submitting && <ArrowRight size={17}/>}
                </button>
                <p className="demo-notice">
                  Pickup only · Payment is collected at pickup.
                </p>
              </form>
            )}
          </section>
        </div>
      )}

      {cartCount > 0 && !cartOpen && !checkoutOpen && (
        <button className="mobile-cart" onClick={() => setCartOpen(true)}>
          <ShoppingBag size={19}/> View cart ({cartCount})
          <strong>{money(total)}</strong>
        </button>
      )}
    </div>
  );
}

function AdminApp() {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState("");
  const [isKitchenAdmin, setIsKitchenAdmin] = useState(false);
  const [orders, setOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [orderError, setOrderError] = useState("");
  const [salesOrders, setSalesOrders] = useState([]);
  const [salesItems, setSalesItems] = useState([]);
  const [salesLoading, setSalesLoading] = useState(false);
  const [salesError, setSalesError] = useState("");
  const [filter, setFilter] = useState("all");
  const [updating, setUpdating] = useState("");
  const [tab, setTab] = useState("orders");
  const [menuItems, setMenuItems] = useState([]);
  const [menuError, setMenuError] = useState("");

  const loadAdminOrders = useCallback(async () => {
    setLoadingOrders(true);
    setOrderError("");

    const { data, error } = await supabase
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      setOrderError(error.message);
      setOrders([]);
      setLoadingOrders(false);
      return;
    }

    const ids = (data || []).map(order => order.id);
    let items = [];

    if (ids.length) {
      const result = await supabase
        .from("order_items")
        .select("*")
        .in("order_id", ids);

      if (result.error) {
        setOrderError(result.error.message);
      } else {
        items = result.data || [];
      }
    }

    setOrders((data || []).map(order => ({
      ...order,
      items: items.filter(item => item.order_id === order.id)
    })));
    setLoadingOrders(false);
  }, []);

  const loadSalesHistory = useCallback(async () => {
    setSalesLoading(true);
    setSalesError("");

    const allRows = [];
    const pageSize = 1000;
    let start = 0;

    while (true) {
      const { data, error } = await supabase
        .from("orders")
        .select("id,created_at,total_amount,status")
        .eq("status", "completed")
        .order("created_at", { ascending: true })
        .range(start, start + pageSize - 1);

      if (error) {
        setSalesError(error.message);
        setSalesLoading(false);
        return;
      }

      const rows = data || [];
      allRows.push(...rows);

      if (rows.length < pageSize) break;
      start += pageSize;
    }

    const allItemRows = [];
    const orderIds = allRows.map(order => order.id);
    const orderBatchSize = 200;

    for (let i = 0; i < orderIds.length; i += orderBatchSize) {
      const batchIds = orderIds.slice(i, i + orderBatchSize);
      let itemStart = 0;
      const itemPageSize = 1000;

      while (true) {
        const { data: itemData, error: itemError } = await supabase
          .from("order_items")
          .select("order_id,item_name,quantity,line_total")
          .in("order_id", batchIds)
          .range(itemStart, itemStart + itemPageSize - 1);

        if (itemError) {
          setSalesError(`Could not load dish sales: ${itemError.message}`);
          setSalesLoading(false);
          return;
        }

        const itemRows = itemData || [];
        allItemRows.push(...itemRows);

        if (itemRows.length < itemPageSize) break;
        itemStart += itemPageSize;
      }
    }

    setSalesOrders(allRows);
    setSalesItems(allItemRows);
    setSalesLoading(false);
  }, []);

  const loadAdminMenu = useCallback(async () => {
    const { data, error } = await supabase
      .from("menu_items")
      .select("*")
      .order("category")
      .order("name");

    if (error) setMenuError(error.message);
    else setMenuItems(data || []);
  }, []);

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (active) {
        setSession(data.session);
        setAuthLoading(false);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, newSession) => {
        setSession(newSession);
      }
    );

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function verifyAdmin() {
      setIsKitchenAdmin(false);
      setOrders([]);
      if (!session?.user?.id) return;

      const { data, error } = await supabase
        .from("admin_users")
        .select("user_id")
        .eq("user_id", session.user.id)
        .maybeSingle();

      if (!active) return;

      if (error) {
        setAuthError(error.message);
        return;
      }

      if (data) {
        setIsKitchenAdmin(true);
        setAuthError("");
      } else {
        setAuthError("This account is not authorised as a kitchen admin.");
      }
    }

    verifyAdmin();
    return () => { active = false; };
  }, [session]);

  useEffect(() => {
    if (!session || !isKitchenAdmin) return;

    let active = true;

    Promise.resolve().then(() => {
      if (active) {
        loadAdminOrders();
        loadAdminMenu();
        loadSalesHistory();
      }
    });

    const channel = supabase
      .channel("kitchen-orders-live")
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "orders"
      }, () => {
        loadAdminOrders();
        loadSalesHistory();
      })
      .subscribe();

    const interval = window.setInterval(loadAdminOrders, 30000);
    const salesInterval = window.setInterval(loadSalesHistory, 60000);

    return () => {
      active = false;
      window.clearInterval(interval);
      window.clearInterval(salesInterval);
      supabase.removeChannel(channel);
    };
  }, [session, isKitchenAdmin, loadAdminOrders, loadAdminMenu, loadSalesHistory]);

  async function signIn(event) {
    event.preventDefault();
    setAuthError("");

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password
    });

    if (error) setAuthError(error.message);
  }

  async function signOut() {
    await supabase.auth.signOut();
    setSession(null);
    setIsKitchenAdmin(false);
  }

  async function updateStatus(orderId, status) {
    setUpdating(orderId);
    setOrderError("");

    const { error } = await supabase
      .from("orders")
      .update({
        status,
        updated_at: new Date().toISOString()
      })
      .eq("id", orderId);

    setUpdating("");

    if (error) {
      setOrderError(error.message);
    } else {
      await loadAdminOrders();
    }
  }

  async function toggleMenuItem(item) {
    setMenuError("");
    const { error } = await supabase
      .from("menu_items")
      .update({
        is_available: !item.is_available,
        updated_at: new Date().toISOString()
      })
      .eq("id", item.id);

    if (error) setMenuError(error.message);
    else await loadAdminMenu();
  }

  const filteredOrders = orders.filter(order =>
    filter === "all" || order.status === filter
  );

  const today = new Date().toLocaleDateString("en-CA");
  const todayOrders = orders.filter(order => order.created_at?.startsWith(today));
  const todaySales = todayOrders
    .filter(order => order.status !== "rejected")
    .reduce((sum, order) => sum + Number(order.total_amount), 0);
  const pendingCount = orders.filter(order => order.status === "pending").length;

  const now = new Date();
  const todayKey = localDateKey(now);
  const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  const lifetimeRevenue = salesOrders.reduce(
    (sum, order) => sum + Number(order.total_amount || 0), 0
  );

  const todayRevenue = salesOrders
    .filter(order => localDateKey(new Date(order.created_at)) === todayKey)
    .reduce((sum, order) => sum + Number(order.total_amount || 0), 0);

  const monthRevenue = salesOrders
    .filter(order => localDateKey(new Date(order.created_at)).slice(0, 7) === monthKey)
    .reduce((sum, order) => sum + Number(order.total_amount || 0), 0);

  const dailyRevenue = Array.from({ length: 14 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 13 + index);
    const key = localDateKey(date);
    const revenue = salesOrders
      .filter(order => localDateKey(new Date(order.created_at)) === key)
      .reduce((sum, order) => sum + Number(order.total_amount || 0), 0);

    return {
      key,
      label: date.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
      revenue
    };
  });

  const monthlyRevenue = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const revenue = salesOrders
      .filter(order => order.created_at?.startsWith(key))
      .reduce((sum, order) => sum + Number(order.total_amount || 0), 0);

    return {
      key,
      label: date.toLocaleDateString("en-IN", { month: "short", year: "2-digit" }),
      revenue
    };
  });

  const dailyMax = Math.max(...dailyRevenue.map(item => item.revenue), 1);
  const monthlyMax = Math.max(...monthlyRevenue.map(item => item.revenue), 1);

  const topDishes = Object.values(
    salesItems.reduce((groups, item) => {
      const name = item.item_name || "Unknown dish";

      if (!groups[name]) {
        groups[name] = {
          name,
          quantity: 0,
          revenue: 0
        };
      }

      groups[name].quantity += Number(item.quantity || 0);
      groups[name].revenue += Number(item.line_total || 0);

      return groups;
    }, {})
  )
    .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue)
    .slice(0, 8);

  const topDishMax = Math.max(
    ...topDishes.map(item => item.quantity),
    1
  );

  if (authLoading) {
    return <div className="admin-loading"><RefreshCw className="spin"/> Loading kitchen...</div>;
  }

  if (!session) {
    return (
      <div className="admin-login-page">
        <div className="admin-login-card">
          <a href="/" className="brand">
            <div className="brand-icon"><Utensils size={22}/></div>
            <div><strong>Organic <span>Biriyani</span> Bites</strong>
              <small>KITCHEN CONTROL</small></div>
          </a>
          <div className="eyebrow">PRIVATE KITCHEN ACCESS</div>
          <h1>Welcome <em>back.</em></h1>
          <p>Sign in to manage incoming pickup orders and your menu.</p>
          <form onSubmit={signIn}>
            <label>Email address<input required type="email" autoComplete="username"
              value={email} onChange={e => setEmail(e.target.value)}
              placeholder="Kitchen admin email"/></label>
            <label>Password
              <div className="password-field">
                <input required type={showPassword ? "text" : "password"}
                  autoComplete="current-password" value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Your password"/>
                <button type="button" onClick={() => setShowPassword(!showPassword)}>
                  {showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}
                </button>
              </div>
            </label>
            {authError && <div className="form-error">{authError}</div>}
            <button className="primary-button full-button" type="submit">
              <LogIn size={17}/> Sign in
            </button>
          </form>
          <a className="back-link" href="/">← Back to customer menu</a>
        </div>
      </div>
    );
  }

  if (!isKitchenAdmin) {
    return (
      <div className="admin-login-page">
        <div className="admin-login-card">
          <CircleAlert size={38}/>
          <h1>Access not enabled</h1>
          <p>{authError || "Checking your kitchen permissions..."}</p>
          <button className="primary-button full-button" onClick={signOut}>
            <LogOut size={17}/> Sign out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <a href="/" className="brand">
          <div className="brand-icon"><Utensils size={21}/></div>
          <div><strong>Organic <span>Biriyani</span> Bites</strong>
            <small>KITCHEN CONTROL</small></div>
        </a>
        <div className="admin-nav-label">WORKSPACE</div>
        <button className={tab === "orders" ? "admin-nav active" : "admin-nav"}
          onClick={() => setTab("orders")}><ClipboardList size={18}/> Orders</button>
        <button className={tab === "menu" ? "admin-nav active" : "admin-nav"}
          onClick={() => setTab("menu")}><Utensils size={18}/> Menu</button>
        <button className={tab === "reports" ? "admin-nav active" : "admin-nav"}
          onClick={() => setTab("reports")}><PackageCheck size={18}/> Reports</button>
        <a href="/" className="admin-nav"><Eye size={18}/> View storefront</a>
        <div className="admin-sidebar-bottom">
          <span>{session.user.email}</span>
          <button className="admin-nav" onClick={signOut}><LogOut size={17}/> Sign out</button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar">
          <div>
            <div className="eyebrow">ORGANIC BIRIYANI BITES</div>
            <h1>{tab === "orders" ? "Orders dashboard" : tab === "menu" ? "Menu management" : "Sales reports"}</h1>
            <p>Manage your kitchen, one order at a time.</p>
          </div>
          <button className="refresh-button" onClick={() => {
            loadAdminOrders();
            loadAdminMenu();
            loadSalesHistory();
          }}><RefreshCw size={16}/> Refresh</button>
        </header>

        {tab === "orders" ? (
          <>
            <div className="stats-grid">
              <div className="stat-card"><span>Today's orders</span>
                <strong>{todayOrders.length}</strong><small>Orders placed today</small></div>
              <div className="stat-card"><span>Today's sales</span>
                <strong>{money(todaySales)}</strong><small>Excludes rejected orders</small></div>
              <div className="stat-card"><span>Awaiting action</span>
                <strong>{pendingCount}</strong><small>Pending orders</small></div>
              <div className="stat-card"><span>Total orders</span>
                <strong>{orders.length}</strong><small>Latest 100 orders</small></div>
            </div>

            <div className="admin-section-heading">
              <div><h2>Incoming orders</h2>
                <p>Live updates are enabled; automatic refresh every 30 seconds.</p></div>
              <select value={filter} onChange={e => setFilter(e.target.value)}>
                <option value="all">All orders</option>
                {statuses.map(status =>
                  <option key={status} value={status}>{statusLabels[status]}</option>
                )}
              </select>
            </div>

            {orderError && <div className="form-error">{orderError}</div>}
            {loadingOrders ? (
              <div className="menu-message"><RefreshCw className="spin"/> Loading orders...</div>
            ) : filteredOrders.length === 0 ? (
              <div className="admin-empty">
                <PackageCheck size={40}/>
                <h3>No orders here yet</h3>
                <p>New customer orders will appear on this screen.</p>
              </div>
            ) : (
              <div className="orders-list">
                {filteredOrders.map(order => (
                  <article className="order-card" key={order.id}>
                    <div className="order-card-top">
                      <div><span className="order-number">{order.order_number}</span>
                        <span className={`status-pill status-${order.status}`}>
                          {statusLabels[order.status] || order.status}
                        </span></div>
                      <strong>{money(order.total_amount)}</strong>
                    </div>
                    <div className="order-customer">
                      <strong>{order.customer_name}</strong>
                      <a href={`tel:${order.customer_phone}`}>{order.customer_phone}</a>
                    </div>
                    <div className="order-meta">
                      <span><Clock size={14}/> Pickup: {order.pickup_date} · {formatPickupTime(order.pickup_time)}</span>
                      <span>{order.payment_method?.toUpperCase()} at pickup</span>
                    </div>
                    <div className="order-lines">
                      {(order.items || []).map(item => (
                        <div key={item.id}>
                          <span>{item.quantity} × {item.item_name}</span>
                          <strong>{money(item.line_total)}</strong>
                        </div>
                      ))}
                    </div>
                    {order.special_instructions && (
                      <div className="order-note">
                        <strong>Customer instructions:</strong> {order.special_instructions}
                      </div>
                    )}
                    <div className="order-actions">
                      <label>Update status
                        <select disabled={updating === order.id}
                          value={order.status}
                          onChange={e => updateStatus(order.id, e.target.value)}>
                          {statuses.map(status =>
                            <option key={status} value={status}>{statusLabels[status]}</option>
                          )}
                        </select>
                      </label>
                      {updating === order.id && <span>Saving...</span>}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        ) : tab === "menu" ? (
          <section className="admin-menu-panel">
            <div className="admin-section-heading">
              <div><h2>Kitchen menu</h2>
                <p>Turn dishes on or off when they are unavailable.</p></div>
            </div>
            {menuError && <div className="form-error">{menuError}</div>}
            <div className="admin-menu-list">
              {menuItems.map(item => (
                <div className="admin-menu-row" key={item.id}>
                  <div><strong>{item.name}</strong>
                    <small>{item.category} · {money(item.price)}</small></div>
                  <label className="availability-toggle">
                    <input type="checkbox" checked={item.is_available}
                      onChange={() => toggleMenuItem(item)}/>
                    <span>{item.is_available ? "Available" : "Unavailable"}</span>
                  </label>
                </div>
              ))}
            </div>
          </section>
        ) : (
          <section className="admin-reports">
            <div className="admin-section-heading">
              <div>
                <h2>Kitchen revenue</h2>
                <p>Based on completed orders recorded in your database.</p>
              </div>
              <span className="report-live-label">Live sales data</span>
            </div>

            {salesError && <div className="form-error">{salesError}</div>}

            <div className="stats-grid report-stats">
              <div className="stat-card">
                <span>Today's collected revenue</span>
                <strong>{money(todayRevenue)}</strong>
                <small>Completed orders today</small>
              </div>
              <div className="stat-card">
                <span>This month's revenue</span>
                <strong>{money(monthRevenue)}</strong>
                <small>Completed orders this month</small>
              </div>
              <div className="stat-card">
                <span>Total collected revenue</span>
                <strong>{money(lifetimeRevenue)}</strong>
                <small>{salesOrders.length} completed orders</small>
              </div>
            </div>

            {salesLoading && salesOrders.length === 0 ? (
              <div className="menu-message">
                <RefreshCw className="spin"/> Loading revenue history...
              </div>
            ) : (
              <>
                <div className="revenue-chart-card">
                  <div className="revenue-chart-heading">
                    <div>
                      <h2>Daily revenue</h2>
                      <p>Collected sales over the last 14 days</p>
                    </div>
                    <strong>{money(dailyRevenue.reduce((sum, item) => sum + item.revenue, 0))}</strong>
                  </div>

                  <div className="revenue-bars daily-bars">
                    {dailyRevenue.map(item => (
                      <div className="revenue-bar-column" key={item.key}>
                        <div className="revenue-bar-value">
                          {item.revenue > 0 ? money(item.revenue) : ""}
                        </div>
                        <div className="revenue-bar-track">
                          <div
                            className="revenue-bar"
                            style={{ height: `${item.revenue > 0 ? Math.max(5, item.revenue / dailyMax * 100) : 0}%` }}
                            title={`${item.label}: ${money(item.revenue)}`}
                          />
                        </div>
                        <span>{item.label}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="revenue-chart-card">
                  <div className="revenue-chart-heading">
                    <div>
                      <h2>Monthly revenue</h2>
                      <p>Collected sales over the last 6 months</p>
                    </div>
                    <strong>{money(monthlyRevenue.reduce((sum, item) => sum + item.revenue, 0))}</strong>
                  </div>

                  <div className="revenue-bars monthly-bars">
                    {monthlyRevenue.map(item => (
                      <div className="revenue-bar-column" key={item.key}>
                        <div className="revenue-bar-value">
                          {item.revenue > 0 ? money(item.revenue) : ""}
                        </div>
                        <div className="revenue-bar-track">
                          <div
                            className="revenue-bar"
                            style={{ height: `${item.revenue > 0 ? Math.max(5, item.revenue / monthlyMax * 100) : 0}%` }}
                            title={`${item.label}: ${money(item.revenue)}`}
                          />
                        </div>
                        <span>{item.label}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="revenue-chart-card top-dishes-card">
                  <div className="revenue-chart-heading">
                    <div>
                      <h2>Top-selling dishes</h2>
                      <p>Ranked by quantity sold in completed orders</p>
                    </div>
                    <strong>
                      {topDishes.reduce((sum, item) => sum + item.quantity, 0)} items sold
                    </strong>
                  </div>

                  {topDishes.length === 0 ? (
                    <div className="menu-message">
                      No completed dish sales yet. Completed orders will appear here.
                    </div>
                  ) : (
                    <div className="top-dishes-list">
                      {topDishes.map((dish, index) => (
                        <div className="top-dish-row" key={dish.name}>
                          <div className="top-dish-rank">{index + 1}</div>

                          <div className="top-dish-details">
                            <div className="top-dish-info">
                              <strong>{dish.name}</strong>
                              <span>{dish.quantity} sold</span>
                            </div>

                            <div className="top-dish-track">
                              <div
                                className="top-dish-fill"
                                style={{
                                  width: `${dish.quantity / topDishMax * 100}%`
                                }}
                              />
                            </div>
                          </div>

                          <strong className="top-dish-revenue">
                            {money(dish.revenue)}
                          </strong>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            <p className="revenue-disclaimer">
              Revenue includes completed orders only. Pending, rejected, and
              cancelled orders are not counted. This is sales revenue, not
              profit after food, packaging, or operating costs.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}

export default App;




