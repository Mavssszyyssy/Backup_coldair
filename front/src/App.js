import {
  Navigate,
  Route,
  createBrowserRouter,
  RouterProvider,
  Routes,
  useLocation,
} from "react-router-dom";
import { Suspense, useEffect } from "react";
import "./App.css";
import { lazyWithReload } from "./utils/lazyWithReload";
import { listenForNavigationIntent } from "./utils/navigationPreload";
import { primeNavigationData } from "./utils/navigationData";
const AdminDashboard = lazyWithReload(() => import("./components/ADMIN/Dashboard/AdminDashboard"), "AdminDashboard");
const AdminInventory = lazyWithReload(() => import("./components/ADMIN/Inventory/AdminInventory"), "AdminInventory");
const AdminProfile = lazyWithReload(() => import("./components/ADMIN/Profile/AdminProfile"), "AdminProfile");
const AdminReports = lazyWithReload(() => import("./components/ADMIN/Reports/AdminReports"), "AdminReports");
const AdminServices = lazyWithReload(() => import("./components/ADMIN/Services/AdminServices"), "AdminServices");
const AdminSettings = lazyWithReload(() => import("./components/ADMIN/Settings/AdminSettings"), "AdminSettings");
const ManagerAmpDashboard = lazyWithReload(() => import("./components/AMP/ManagerAmpDashboard"), "ManagerAmpDashboard");
const OwnerAmpDashboard = lazyWithReload(() => import("./components/AMP/OwnerAmpDashboard"), "OwnerAmpDashboard");
const LegalPolicyPage = lazyWithReload(() => import("./components/legal/LegalPolicyPage"), "LegalPolicyPage");
const TechnicianMobileNotice = lazyWithReload(() => import("./components/common/TechnicianMobileNotice"), "TechnicianMobileNotice");
import { getRoleHomePath, TECHNICIAN_MOBILE_NOTICE_PATH } from "./domain/webRoleHome";
const SuperAdminAlerts = lazyWithReload(() => import("./components/SUPERADMIN/Dashboard/SuperAdminAlerts"), "SuperAdminAlerts");
const SuperAdminBranches = lazyWithReload(() => import("./components/SUPERADMIN/Dashboard/SuperAdminBranches"), "SuperAdminBranches");
const SuperAdminDashboard = lazyWithReload(() => import("./components/SUPERADMIN/Dashboard/SuperAdminDashboard"), "SuperAdminDashboard");
const SuperAdminInventory = lazyWithReload(() => import("./components/SUPERADMIN/Dashboard/SuperAdminInventory"), "SuperAdminInventory");
const SuperAdminServices = lazyWithReload(() => import("./components/SUPERADMIN/Dashboard/SuperAdminServices"), "SuperAdminServices");
const SuperAdminSettings = lazyWithReload(() => import("./components/SUPERADMIN/Dashboard/SuperAdminSettings"), "SuperAdminSettings");
const SuperAdminProfile = lazyWithReload(() => import("./components/SUPERADMIN/Dashboard/SuperAdminProfile"), "SuperAdminProfile");
const CustomerChatbot = lazyWithReload(() => import("./components/chatbot/CustomerChatbot"), "CustomerChatbot");
const Checkout = lazyWithReload(() => import("./components/checkout/Checkout"), "Checkout");
const OrderConfirmation = lazyWithReload(() => import("./components/checkout/OrderConfirmation"), "OrderConfirmation");
import GlobalDialog from "./components/common/GlobalDialog";
import ApplicationErrorBoundary from "./components/common/ApplicationErrorBoundary";
import BackendConnectionBanner from "./components/common/BackendConnectionBanner";
import LoadingSkeleton from "./components/common/LoadingSkeleton";
import { translateText } from "./utils/customerI18n";
import { sanitizeUnsupportedTextInput } from "./domain/textFieldValidation";
import { sanitizePasswordInput } from "./domain/passwordStrength";
import { sanitizePhoneFieldInput } from "./utils/phMobileValidation";
import LoginPromptModal from "./components/common/LoginPromptModal";
const Contact = lazyWithReload(() => import("./components/contact/Contact"), "Contact");
const FaqPage = lazyWithReload(() => import("./components/faq/FaqPage"), "FaqPage");
const Home = lazyWithReload(() => import("./components/home/Home"), "Home");
const Login = lazyWithReload(() => import("./components/login/Login"), "Login");
const MyUnit = lazyWithReload(() => import("./components/myunit/MyUnit"), "MyUnit");
const MyOrders = lazyWithReload(() => import("./components/orders/MyOrders"), "MyOrders");
const ReceiptView = lazyWithReload(() => import("./components/receipt/ReceiptView"), "ReceiptView");
const ForgotPassword = lazyWithReload(() => import("./components/recover/ForgotPassword"), "ForgotPassword");
const Register = lazyWithReload(() => import("./components/register/Register"), "Register");
const Services = lazyWithReload(() => import("./components/services/Services"), "Services");
const Settings = lazyWithReload(() => import("./components/settings/Settings"), "Settings");
const loadShop = () => import("./components/shop/Shop");
const Shop = lazyWithReload(loadShop, "Shop");
import { AdminSettingsProvider } from "./context/AdminSettingsContext";
import { CartProvider } from "./context/CartContext";
import { UserProvider, useUser } from "./context/UserContext";

export function preloadShopRoute() {
  // Route rendering still owns loading feedback and chunk recovery.
  void loadShop().catch(() => {});
}

function RouteLoading() {
  const { currentLanguage } = useUser();
  return <main className="loading-screen"><LoadingSkeleton label={translateText("Loading…", currentLanguage)} variant="detail" count={2} /></main>;
}

const RoleRoute = ({ allowedRoles, children }) => {
  const { isAuthenticated, loading, userRole } = useUser();
  const location = useLocation();

  if (loading) {
    return <RouteLoading />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return allowedRoles.includes(userRole) ? (
    children
  ) : (
    <Navigate to={getRoleHomePath(userRole)} replace />
  );
};

// Public Route wrapper redirects signed-in customers to the catalogue.
const PublicRoute = ({ children }) => {
  const { isAuthenticated, loading, userRole } = useUser();

  if (loading) {
    return <RouteLoading />;
  }

  return !isAuthenticated ? (
    children
  ) : (
    <Navigate to={getRoleHomePath(userRole)} replace />
  );
};

// Home Route - Accessible to both authenticated and unauthenticated users
const HomeRoute = ({ children }) => {
  const { loading } = useUser();

  if (loading) {
    return <RouteLoading />;
  }

  return children;
};

// Main App content with routes
export function AppContent() {
  const {
    isAuthenticated,
    loading,
    userRole,
    showLoginPrompt,
    loginPromptMessage,
    hideAuthRequiredPrompt,
  } = useUser();
  const location = useLocation();

  useEffect(() => listenForNavigationIntent({ role: userRole, preloadData: primeNavigationData }), [userRole]);

  useEffect(() => {
    const isTextControl = (target) => target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
    const candidateWithInsertion = (target, inserted) => {
      const start = target.selectionStart ?? target.value.length;
      const end = target.selectionEnd ?? start;
      return target.value.slice(0, start) + inserted + target.value.slice(end);
    };
    const rejectUnsupportedValue = (target, candidate) => {
      const type = target instanceof HTMLInputElement ? target.type.toLowerCase() : "textarea";
      let error = "";
      if (type === "tel" && sanitizePhoneFieldInput(candidate, "") !== candidate) {
        error = "Use digits and standard phone formatting only.";
      } else if (type === "password" && target.autocomplete === "new-password" && sanitizePasswordInput(candidate, "") !== candidate) {
        error = "New passwords cannot contain spaces, emojis, or invisible characters.";
      } else if (["text", "email", "search", "url", "textarea"].includes(type) && sanitizeUnsupportedTextInput(candidate, "") !== candidate) {
        error = "Emojis and unsupported characters are not allowed here.";
      }
      target.setCustomValidity(error);
      return Boolean(error);
    };
    const onBeforeInput = (event) => {
      const target = event.target;
      if (!isTextControl(target) || !event.inputType?.startsWith("insert") || typeof event.data !== "string") return;
      if (rejectUnsupportedValue(target, candidateWithInsertion(target, event.data))) event.preventDefault();
    };
    const onPaste = (event) => {
      const target = event.target;
      if (!isTextControl(target)) return;
      const inserted = event.clipboardData?.getData("text");
      if (typeof inserted === "string" && rejectUnsupportedValue(target, candidateWithInsertion(target, inserted))) event.preventDefault();
    };
    const onInput = (event) => {
      const target = event.target;
      if (isTextControl(target) && !rejectUnsupportedValue(target, target.value)) target.setCustomValidity("");
    };
    document.addEventListener("beforeinput", onBeforeInput, true);
    document.addEventListener("paste", onPaste, true);
    document.addEventListener("input", onInput, true);
    return () => {
      document.removeEventListener("beforeinput", onBeforeInput, true);
      document.removeEventListener("paste", onPaste, true);
      document.removeEventListener("input", onInput, true);
    };
  }, []);

  if (loading) {
    return <RouteLoading />;
  }

  const hiddenChatbotRoutes = ["/login", "/register", "/forgot-password", "/privacy"];
  const isTermsRoute = location.pathname.startsWith("/terms");
  const shouldShowCustomerChatbot =
    isAuthenticated &&
    userRole === "customer" &&
    !hiddenChatbotRoutes.includes(location.pathname) &&
    !isTermsRoute;

  return (
    <>
      <Suspense fallback={<RouteLoading />}>
      <Routes>
        {/* Shopping is the primary customer entry point. */}
        <Route path="/" element={<Navigate to="/shop" replace />} />
        {/* Public routes */}
        <Route
          path="/login"
          element={
            <PublicRoute>
              <Login />
            </PublicRoute>
          }
        />
        <Route
          path="/register"
          element={
            <PublicRoute>
              <Register />
            </PublicRoute>
          }
        />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        {/* Public legal documents used during registration and checkout. */}
        <Route path="/terms" element={<Navigate to="/terms/app" replace />} />
        <Route
          path="/terms/warranty"
          element={<LegalPolicyPage policyId="warranty" />}
        />
        <Route
          path="/terms/service"
          element={<LegalPolicyPage policyId="service" />}
        />
        <Route
          path="/terms/app"
          element={<LegalPolicyPage policyId="app" />}
        />
        <Route
          path="/privacy"
          element={<LegalPolicyPage policyId="privacy" />}
        />
        {/* Home route - accessible to both authenticated and unauthenticated users */}
        <Route
          path="/home"
          element={
            <HomeRoute>
              <Home />
            </HomeRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <RoleRoute allowedRoles={["customer"]}>
              <Navigate to="/settings?tab=profile" replace />
            </RoleRoute>
          }
        />
        <Route
          path="/settings"
          element={
            <RoleRoute allowedRoles={["customer"]}>
              <Settings />
            </RoleRoute>
          }
        />
        <Route
          path="/myunit"
          element={
            <RoleRoute allowedRoles={["customer"]}>
              <MyUnit />
            </RoleRoute>
          }
        />
        <Route
          path="/shop"
          element={
            <HomeRoute>
              <Shop />
            </HomeRoute>
          }
        />
        <Route
          path="/contact"
          element={
            <RoleRoute allowedRoles={["customer"]}>
              <Contact />
            </RoleRoute>
          }
        />
        <Route
          path="/services"
          element={
            <RoleRoute allowedRoles={["customer"]}>
              <Services />
            </RoleRoute>
          }
        />
        <Route path="/get-the-app" element={<Navigate to="/services" replace />} />
        <Route
          path="/checkout"
          element={
            <RoleRoute allowedRoles={["customer"]}>
              <Checkout />
            </RoleRoute>
          }
        />
        <Route
          path="/order-confirmation/:orderId"
          element={
            <RoleRoute allowedRoles={["customer"]}>
              <OrderConfirmation />
            </RoleRoute>
          }
        />
        <Route
          path="/my-orders"
          element={
            <RoleRoute allowedRoles={["customer"]}>
              <MyOrders />
            </RoleRoute>
          }
        />{" "}
        <Route
          path="/receipt/:orderId"
          element={
            <RoleRoute allowedRoles={["customer", "admin", "superadmin"]}>
              <ReceiptView />
            </RoleRoute>
          }
        />
        <Route
          path="/faq"
          element={
            <HomeRoute>
              <FaqPage />
            </HomeRoute>
          }
        />
        {/* Role-based dashboards */}
        <Route
          path="/admin/dashboard"
          element={
            <RoleRoute allowedRoles={["admin"]}>
              <AdminDashboard />
            </RoleRoute>
          }
        />
        <Route
          path="/admin/inventory"
          element={
            <RoleRoute allowedRoles={["admin"]}>
              <AdminInventory />
            </RoleRoute>
          }
        />
        <Route
          path="/admin/services"
          element={
            <RoleRoute allowedRoles={["admin"]}>
              <AdminServices />
            </RoleRoute>
          }
        />
        <Route
          path="/admin/reorder"
          element={
            <RoleRoute allowedRoles={["admin"]}>
              <Navigate to="/admin/inventory?tab=reorder" replace />
            </RoleRoute>
          }
        />
        <Route
          path="/admin/reports"
          element={
            <RoleRoute allowedRoles={["admin"]}>
              <AdminReports />
            </RoleRoute>
          }
        />
        <Route
          path="/admin/serial-qrs"
          element={
            <RoleRoute allowedRoles={["admin"]}>
              <Navigate to="/admin/inventory?tab=serial-qr" replace />
            </RoleRoute>
          }
        />
        <Route
          path="/admin/settings"
          element={
            <RoleRoute allowedRoles={["admin"]}>
              <AdminSettings />
            </RoleRoute>
          }
        />
        <Route
          path="/admin/profile"
          element={
            <RoleRoute allowedRoles={["admin"]}>
              <AdminProfile />
            </RoleRoute>
          }
        />
        <Route
          path="/admin/services/orders"
          element={
            <RoleRoute allowedRoles={["admin"]}>
              <Navigate to="/admin/services" replace />
            </RoleRoute>
          }
        />
        <Route
          path="/admin/services/technicians"
          element={
            <RoleRoute allowedRoles={["admin"]}>
              <Navigate to="/admin/services?tab=technicians" replace />
            </RoleRoute>
          }
        />
        <Route
          path="/admin/store"
          element={
            <RoleRoute allowedRoles={["admin"]}>
              <Navigate to="/admin/inventory" replace />
            </RoleRoute>
          }
        />
        <Route
          path="/admin/technicians"
          element={
            <RoleRoute allowedRoles={["admin"]}>
              <Navigate to="/admin/services?tab=technicians" replace />
            </RoleRoute>
          }
        />
        <Route
          path="/admin/orders"
          element={
            <RoleRoute allowedRoles={["admin"]}>
              <Navigate to="/admin/services" replace />
            </RoleRoute>
          }
        />
        <Route
          path="/admin/maintenance"
          element={
            <RoleRoute allowedRoles={["admin"]}>
              <Navigate to="/admin/services?tab=service-requests" replace />
            </RoleRoute>
          }
        />
        <Route
          path="/admin/service-requests"
          element={
            <RoleRoute allowedRoles={["admin"]}>
              <Navigate to="/admin/services?tab=service-requests" replace />
            </RoleRoute>
          }
        />
        {/* Retired bookmarks show guidance, never an operational web workspace. */}
        <Route path="/tech/*" element={<Navigate to={TECHNICIAN_MOBILE_NOTICE_PATH} replace />} />
        <Route path={TECHNICIAN_MOBILE_NOTICE_PATH} element={<RoleRoute allowedRoles={["technician"]}><TechnicianMobileNotice /></RoleRoute>} />
        <Route
          path="/manager/amp"
          element={
            <RoleRoute allowedRoles={["manager", "owner", "admin", "superadmin"]}>
              <ManagerAmpDashboard />
            </RoleRoute>
          }
        />
        <Route
          path="/owner/amp"
          element={
            <RoleRoute allowedRoles={["owner", "superadmin"]}>
              <OwnerAmpDashboard />
            </RoleRoute>
          }
        />
        <Route
          path="/superadmin/dashboard"
          element={
            <RoleRoute allowedRoles={["superadmin"]}>
              <SuperAdminDashboard />
            </RoleRoute>
          }
        />
        <Route
          path="/superadmin/branches"
          element={
            <RoleRoute allowedRoles={["superadmin"]}>
              <SuperAdminBranches />
            </RoleRoute>
          }
        />
        <Route
          path="/superadmin/inventory"
          element={
            <RoleRoute allowedRoles={["superadmin"]}>
              <SuperAdminInventory />
            </RoleRoute>
          }
        />
        <Route
          path="/admin/services/service-requests"
          element={
            <RoleRoute allowedRoles={["admin"]}>
              <Navigate to="/admin/services?tab=service-requests" replace />
            </RoleRoute>
          }
        />
        <Route
          path="/superadmin/reorders"
          element={
            <RoleRoute allowedRoles={["superadmin"]}>
              <Navigate to="/superadmin/inventory?tab=reorders" replace />
            </RoleRoute>
          }
        />
        <Route
          path="/superadmin/services"
          element={
            <RoleRoute allowedRoles={["superadmin"]}>
              <SuperAdminServices />
            </RoleRoute>
          }
        />
        <Route
          path="/superadmin/orders"
          element={
            <RoleRoute allowedRoles={["superadmin"]}>
              <Navigate to="/superadmin/services?tab=orders" replace />
            </RoleRoute>
          }
        />
        <Route
          path="/superadmin/maintenance"
          element={
            <RoleRoute allowedRoles={["superadmin"]}>
              <Navigate to="/superadmin/services?tab=service-requests" replace />
            </RoleRoute>
          }
        />
        <Route
          path="/superadmin/technicians"
          element={
            <RoleRoute allowedRoles={["superadmin"]}>
              <Navigate to="/superadmin/services?tab=technicians" replace />
            </RoleRoute>
          }
        />
        <Route
          path="/superadmin/serial-qrs"
          element={
            <RoleRoute allowedRoles={["superadmin"]}>
              <Navigate to="/superadmin/inventory?tab=serial-qr" replace />
            </RoleRoute>
          }
        />
        <Route
          path="/superadmin/reports"
          element={
            <RoleRoute allowedRoles={["superadmin"]}>
              <AdminReports />
            </RoleRoute>
          }
        />
        <Route
          path="/superadmin/settings"
          element={
            <RoleRoute allowedRoles={["superadmin"]}>
              <SuperAdminSettings />
            </RoleRoute>
          }
        />
        <Route
          path="/superadmin/profile"
          element={
            <RoleRoute allowedRoles={["superadmin"]}>
              <SuperAdminProfile />
            </RoleRoute>
          }
        />
        <Route
          path="/superadmin/alerts"
          element={
            <RoleRoute allowedRoles={["superadmin"]}>
              <SuperAdminAlerts />
            </RoleRoute>
          }
        />
        {/* Catch all - redirect to the customer catalogue */}
        <Route path="*" element={<Navigate to="/shop" replace />} />
      </Routes>
      </Suspense>
      {shouldShowCustomerChatbot && (
        <Suspense fallback={null}>
          <CustomerChatbot />
        </Suspense>
      )}
      <LoginPromptModal
        isOpen={showLoginPrompt}
        onClose={hideAuthRequiredPrompt}
        message={loginPromptMessage}
      />
    </>
  );
}

let appRouter;

function AppDialog() {
  const { currentLanguage } = useUser();
  return <GlobalDialog language={currentLanguage} />;
}

function App() {
  appRouter ??= createBrowserRouter([{
    path: "*",
    element: (
      <div className="App">
        <BackendConnectionBanner />
        <AppContent />
        <AppDialog />
      </div>
    ),
  }]);
  return (
    <ApplicationErrorBoundary>
      <UserProvider>
        <AdminSettingsProvider>
          <CartProvider>
            <RouterProvider router={appRouter} />
          </CartProvider>
        </AdminSettingsProvider>
      </UserProvider>
    </ApplicationErrorBoundary>
  );
}

export default App;
