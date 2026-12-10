import { useNavigate } from "react-router-dom";
import CommerceOverview from "../../common/CommerceOverview";
import { useUser } from "../../../context/UserContext";
import { translateText } from "../../../utils/customerI18n";
import AdminLayout from "../Common/AdminLayout";
import "./styles.css";

export default function AdminDashboard() {
  const { user, currentLanguage } = useUser();
  const t = (value) => translateText(value, currentLanguage);
  const navigate = useNavigate();
  return (
    <AdminLayout title={t("Commerce analytics")}>
      <div className="admin-dashboard commerce-dashboard">
        <CommerceOverview assignedBranch={user?.activeBranch || user?.assignedBranch} t={t} tools={
          <div className="overview-actions">
            <button type="button" onClick={() => navigate("/admin/services/orders")}>{t("Process orders")}</button>
            <button type="button" onClick={() => navigate("/admin/inventory")}>{t("Review inventory")}</button>
            <button type="button" onClick={() => navigate("/admin/services/technicians")}>{t("Manage technicians")}</button>
          </div>
        } />
      </div>
    </AdminLayout>
  );
}
