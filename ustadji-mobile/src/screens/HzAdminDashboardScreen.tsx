import { BRAND } from "../theme/brand";
import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from "react-native";
import {
  ArrowLeft,
  LayoutDashboard,
  Users,
  ShieldAlert,
  Settings,
  TrendingUp,
  Activity,
  DollarSign,
  AlertCircle,
  CheckCircle2,
  Bell,
  UserRound,
  Wrench,
} from "lucide-react-native";
import { HzCard, HzButton } from "../components/HzPrimitives";
import { BrandIcon } from "../components/BrandIcon";
import { api } from "../services/api";

type AdminTab = "dashboard" | "users" | "disputes" | "monitoring";

export const HzAdminDashboardScreen: React.FC<{ onNavigate: (s: string) => void }> = ({
  onNavigate,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>("dashboard");
  const [disputesList, setDisputesList] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadDisputes();
  }, []);

  async function loadDisputes() {
    try {
      setLoading(true);
      const data = await api.getBookings(undefined, undefined, "DISPUTED");
      setDisputesList(data || []);
    } catch (e) {
      console.warn("Error loading disputed bookings:", e);
    } finally {
      setLoading(false);
    }
  }

  const handleAdminResolve = async (bookingId: string, resolution: "COMPLETED" | "CANCELLED") => {
    try {
      setLoading(true);
      const note = resolution === "COMPLETED"
        ? "Admin Resolution: Dispute settled in favor of Provider (Payout released)"
        : "Admin Resolution: Dispute settled in favor of Customer (Refund issued)";

      await api.updateBookingStatus(bookingId, resolution, note, "ADMIN");
      Alert.alert(
        "Dispute Resolved",
        resolution === "COMPLETED"
          ? "Case closed: Payout released to provider."
          : "Case closed: Customer refunded & booking cancelled."
      );
      loadDisputes();
    } catch (e) {
      Alert.alert("Error Resolving Dispute", (e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const stats = [
    { title: "Total Bookings", val: "1,420", change: "+14.2%", icon: TrendingUp, color: BRAND.navy },
    { title: "Active Disputes", val: String(disputesList.length), change: "Requires review", icon: ShieldAlert, color: BRAND.navy },
    { title: "Ustads Online", val: "84 Ustads", change: "Islamabad / Rwp", icon: Users, color: BRAND.navy },
    { title: "Today Revenue", val: "PKR 148.5K", change: "+18%", icon: DollarSign, color: BRAND.navy },
  ];

  return (
    <ScrollView style={styles.container}>
      {/* ADMIN HEADER WITH BACK BUTTON */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => onNavigate("login")} style={{ padding: 6, borderRadius: 20, backgroundColor: BRAND.white, borderWidth: 1, borderColor: BRAND.navy14, marginRight: 8 }}>
          <ArrowLeft size={22} color={BRAND.navy} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Admin Operations Center</Text>
          <Text style={styles.subtitle}>UstadJi Platform Control & Mediation Hub</Text>
        </View>
        <TouchableOpacity style={styles.headerIconCircle} onPress={loadDisputes}>
          <Bell size={18} color={BRAND.navy} />
        </TouchableOpacity>
      </View>

      {/* ADMIN SUB-NAV */}
      <View style={styles.tabNav}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === "dashboard" && styles.tabBtnActive]}
          onPress={() => setActiveTab("dashboard")}
        >
          <LayoutDashboard size={16} color={activeTab === "dashboard" ? BRAND.white : BRAND.navy} />
          <Text style={[styles.tabText, activeTab === "dashboard" && styles.tabTextActive]}>
            Overview
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, activeTab === "disputes" && styles.tabBtnActive]}
          onPress={() => setActiveTab("disputes")}
        >
          <ShieldAlert size={16} color={activeTab === "disputes" ? BRAND.white : BRAND.navy} />
          <Text style={[styles.tabText, activeTab === "disputes" && styles.tabTextActive]}>
            Disputes ({disputesList.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, activeTab === "monitoring" && styles.tabBtnActive]}
          onPress={() => setActiveTab("monitoring")}
        >
          <Activity size={16} color={activeTab === "monitoring" ? BRAND.white : BRAND.navy} />
          <Text style={[styles.tabText, activeTab === "monitoring" && styles.tabTextActive]}>
            Monitoring
          </Text>
        </TouchableOpacity>
      </View>

      {/* STAT CARDS GRID */}
      <View style={styles.statsGrid}>
        {stats.map((st, i) => {
          const Icon = st.icon;
          return (
            <HzCard key={i} style={styles.statCard}>
              <View style={styles.statHeader}>
                <Text style={styles.statTitle}>{st.title}</Text>
                <BrandIcon icon={Icon} variant="inline" size={18} color={st.color} />
              </View>
              <Text style={styles.statVal}>{st.val}</Text>
              <Text style={[styles.statChange, { color: st.color }]}>{st.change}</Text>
            </HzCard>
          );
        })}
      </View>

      {/* DISPUTES SECTION */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>
          Active Disputes Requiring Admin Resolution ({disputesList.length})
        </Text>
        <TouchableOpacity onPress={loadDisputes}>
          <Text style={styles.seeAll}>Refresh</Text>
        </TouchableOpacity>
      </View>

      {disputesList.length === 0 ? (
        <HzCard style={styles.disputeCard}>
          <View style={styles.emptyDisputes}>
            <BrandIcon icon={CheckCircle2} variant="badge" size={18} />
            <Text style={styles.emptyDisputesText}>
              No open disputes. All bookings are running smoothly.
            </Text>
          </View>
        </HzCard>
      ) : (
        disputesList.map((dsp) => (
          <HzCard key={dsp.id} style={styles.disputeCard}>
            <View style={styles.disputeHeader}>
              <Text style={styles.disputeId}>{dsp.bookingCode || dsp.id.slice(0, 8)} • {dsp.serviceCategory}</Text>
              <View style={styles.openBadge}>
                <Text style={styles.openBadgeText}>DISPUTED</Text>
              </View>
            </View>

            <View style={styles.disputeUserRow}>
              <BrandIcon icon={UserRound} variant="inline" size={14} />
              <Text style={styles.disputeUsers}>
                Customer: {dsp.customer?.fullName || dsp.customerId}
              </Text>
            </View>
            <View style={styles.disputeUserRow}>
              <BrandIcon icon={Wrench} variant="inline" size={14} />
              <Text style={styles.disputeUsers}>
                Provider: {dsp.provider?.fullName || dsp.providerId}
              </Text>
            </View>
            <Text style={styles.disputeIssue}>
              Reason: {dsp.cancellationReason || "Dispute logged via mobile app"}
            </Text>

            {dsp.statusHistory && dsp.statusHistory.length > 0 && (
              <Text style={{ fontSize: 11, color: BRAND.navy58, marginTop: 4 }}>
                Last changed by: {dsp.statusHistory[0].changedBy} ({new Date(dsp.statusHistory[0].createdAt).toLocaleTimeString()})
              </Text>
            )}

            <View style={{ gap: 8, marginTop: 12 }}>
              <HzButton
                label="Resolve: Release Payout to Provider"
                style={{ backgroundColor: BRAND.navy }}
                onPress={() => handleAdminResolve(dsp.id, "COMPLETED")}
              />
              <HzButton
                label="Resolve: Issue Full Refund & Cancel"
                variant="danger"
                onPress={() => handleAdminResolve(dsp.id, "CANCELLED")}
              />
            </View>
          </HzCard>
        ))
      )}

      {/* AI SYSTEM HEALTH MONITOR */}
      <HzCard style={styles.healthCard}>
        <View style={styles.healthHeader}>
          <Activity size={20} color={BRAND.navy} />
          <Text style={styles.healthTitle}>Platform Health</Text>
          <View style={styles.healthyPill}>
            <Text style={styles.healthyPillText}>100% Operational</Text>
          </View>
        </View>

        <View style={styles.serviceRow}>
          <Text style={styles.serviceName}>Dispute Settlement Engine</Text>
          <Text style={styles.serviceMeta}>Escrow lock active</Text>
        </View>
        <View style={styles.serviceRow}>
          <Text style={styles.serviceName}>NestJS Backend API</Text>
          <Text style={styles.serviceMeta}>Port 4000 • Connected</Text>
        </View>
      </HzCard>

      <View style={{ height: 40 }} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BRAND.white,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    color: BRAND.navy,
  },
  subtitle: {
    fontSize: 12,
    color: BRAND.navy75,
    marginTop: 2,
  },
  headerIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: BRAND.white,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: BRAND.navy14,
  },
  tabNav: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 16,
  },
  tabBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: BRAND.white,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BRAND.navy14,
  },
  tabBtnActive: {
    backgroundColor: BRAND.navy,
    borderColor: BRAND.navy,
  },
  tabText: {
    fontSize: 12,
    fontWeight: "600",
    color: BRAND.navy,
  },
  tabTextActive: {
    color: BRAND.white,
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 16,
  },
  statCard: {
    width: "48%",
  },
  statHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  statTitle: {
    fontSize: 12,
    color: BRAND.navy75,
  },
  statVal: {
    fontSize: 18,
    fontWeight: "800",
    color: BRAND.navy,
  },
  statChange: {
    fontSize: 11,
    fontWeight: "600",
    marginTop: 4,
  },
  healthCard: {
    marginTop: 16,
    marginBottom: 20,
    gap: 10,
  },
  healthHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 6,
  },
  healthTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: BRAND.navy,
  },
  healthyPill: {
    marginLeft: "auto",
    backgroundColor: BRAND.ice50,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  healthyPillText: {
    fontSize: 10,
    fontWeight: "600",
    color: BRAND.navy,
  },
  serviceRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: BRAND.white,
  },
  serviceName: {
    fontSize: 12,
    fontWeight: "600",
    color: BRAND.navy,
  },
  serviceMeta: {
    fontSize: 11,
    color: BRAND.navy75,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: BRAND.navy,
  },
  seeAll: {
    fontSize: 12,
    fontWeight: "600",
    color: BRAND.navy,
  },
  disputeCard: {
    marginBottom: 12,
    padding: 14,
  },
  disputeHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  disputeId: {
    fontSize: 13,
    fontWeight: "700",
    color: BRAND.navy,
  },
  openBadge: {
    backgroundColor: BRAND.ice50,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  openBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: BRAND.navy,
  },
  disputeUsers: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
    color: BRAND.navy,
    marginBottom: 4,
  },
  disputeUserRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  emptyDisputes: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 10,
  },
  emptyDisputesText: {
    flexShrink: 1,
    fontSize: 13,
    color: BRAND.navy75,
    textAlign: "center",
  },
  disputeIssue: {
    fontSize: 12,
    color: BRAND.navy75,
    marginBottom: 4,
  },
});
