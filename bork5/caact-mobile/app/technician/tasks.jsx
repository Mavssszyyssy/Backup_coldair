// app/(technician)/tasks.jsx
import LoadingSkeleton from "../../components/ui/LoadingSkeleton";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { startLiveRefresh } from "../../services/liveRefresh";
import React, { useMemo, useState } from "react";
import { Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import TechnicianScreen, {
  TechHero,
} from "../../components/technician/TechnicianScreen";
import TechButton from "../../components/technician/TechButton";
import Card from "../../components/ui/Card";
import EmptyState from "../../components/ui/EmptyState";
import IconRow from "../../components/ui/IconRow";
import KeyboardAwareScrollView from "../../components/ui/KeyboardAwareScrollView";
import StatusChip from "../../components/ui/StatusChip";
import { COLORS, FONT, RADIUS, SPACING } from "../../constants/theme";
import { useUserContext } from "../../context/UserContext";
import { getTasksByTechnician, TASK_STATUS } from "../../services/taskStorage";
import { countTasksByScheduleWindow, manilaDateKey, taskMatchesScheduleWindow } from "../../services/taskScheduleFilter";
import { sortTechnicianWorkOrders } from "../../services/technicianWorkOrderSort";
import { workOrderRouteFilters } from "../../services/technicianWorkOrderFilters";
import { priorityPresentation, taskPriorityKey } from "../../services/technicianPriority";
import { workOrderStatusKey, workOrderStatusPresentation } from "../../services/technicianWorkOrderPresentation";
import { useInterfaceLanguage } from "../../hooks/useInterfaceLanguage";
import { sanitizeUnsupportedTextInput } from "../../utils/textFieldValidation";

const WORK_FILTERS = [
  { key: "all", label: "All" },
  { key: "active", label: "Active" },
  { key: "in-progress", label: "In progress" },
  { key: "pending", label: "Awaiting Admin" },
  { key: "on-hold", label: "On hold" },
  { key: "completed", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
];

const STATUS_GROUPS = {
  active: new Set(["accepted", "on-the-way", "arrived", "installing", "in-progress"]),
};

const taskStatusKey = workOrderStatusKey;
const PRIORITY_FILTERS = [
  { key: "all", label: "Any priority" },
  { key: "urgent", label: "Urgent" },
  { key: "high", label: "High" },
  { key: "medium", label: "Medium" },
  { key: "normal", label: "Normal" },
  { key: "low", label: "Low" },
];
const PAGE_SIZE = 8;
const SCHEDULE_FILTERS = [
  { key: "today", label: "Today" },
  { key: "upcoming", label: "Upcoming" },
  { key: "all", label: "All dates" },
];

const taskMatchesQuery = (task = {}, query = "") => {
  const term = String(query || "").trim().toLowerCase();
  if (!term) return true;
  const searchable = [
    task.title,
    task.issueType,
    task.taskCode,
    task.orderCode,
    task.customerName,
    task.address,
    task.unitName,
    task.unitType,
    task.customerPhone,
    task.timeSlot,
    task.schedule?.driverName,
    task.schedule?.notes,
    ...getTaskSerials(task),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return searchable.includes(term);
};

function getTaskSerials(task = {}) {
  const safeTask = task && typeof task === "object" ? task : {};
  const progressSerials = Array.isArray(safeTask.registrationProgress?.requiredSerials)
    ? safeTask.registrationProgress.requiredSerials
    : [];
  const directSerials = Array.isArray(safeTask.serialNumbers) ? safeTask.serialNumbers : [];
  const itemSerials = (Array.isArray(safeTask.items) ? safeTask.items : [])
    .flatMap((item = {}) => [
      ...(Array.isArray(item.serialNumbers) ? item.serialNumbers : []),
      ...(Array.isArray(item.serialUnits)
        ? item.serialUnits.map((unit) => unit?.serialNumber)
        : []),
    ]);
  return Array.from(new Set([...progressSerials, ...directSerials, ...itemSerials]
    .map((serial) => String(serial || "").trim())
    .filter(Boolean)));
}

function FilterSheet({
  visible,
  onClose,
  statusFilter,
  priorityFilter,
  searchQuery,
  onStatusChange,
  onPriorityChange,
  onSearchChange,
  tasks,
}) {
  const { t } = useInterfaceLanguage();
  const { bottom } = useSafeAreaInsets();
  const closeSheet = () => {
    Keyboard.dismiss();
    onClose();
  };
  const clearFilters = () => {
    onStatusChange("all");
    onPriorityChange("all");
    onSearchChange("");
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={closeSheet}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Pressable
        onPress={closeSheet}
        style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(15, 23, 42, 0.44)" }}
      >
        <Pressable
          onPress={() => {}}
          style={{ maxHeight: "88%", backgroundColor: COLORS.bg, borderTopLeftRadius: RADIUS.xl, borderTopRightRadius: RADIUS.xl }}
        >
          <KeyboardAwareScrollView minBottomPadding={SPACING.md + bottom} contentContainerStyle={{ padding: SPACING.md }}>
          <View style={{ width: 42, height: 5, borderRadius: RADIUS.full, backgroundColor: COLORS.borderInput, alignSelf: "center", marginBottom: SPACING.sm }} />
          <View style={{ flexDirection: "row", alignItems: "center", marginBottom: SPACING.md }}>
            <View style={{ width: 40, height: 40, borderRadius: RADIUS.md, backgroundColor: COLORS.techLight, alignItems: "center", justifyContent: "center", marginRight: SPACING.sm }}>
              <Ionicons name="options-sharp" size={21} color={COLORS.tech} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: COLORS.textPrimary, fontSize: FONT.lg, fontWeight: FONT.black }}>{t("Filter work orders")}</Text>
              <Text style={{ color: COLORS.textSecondary, fontSize: FONT.sm, marginTop: 2 }}>{t("Find work by status, priority, customer, or reference")}</Text>
            </View>
            <TouchableOpacity onPress={closeSheet} hitSlop={12} accessibilityLabel={t("Close filters")}>
              <Ionicons name="close-sharp" size={24} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          <View style={{ flexDirection: "row", alignItems: "center", minHeight: 46, borderWidth: 1, borderColor: COLORS.borderInput, borderRadius: RADIUS.md, paddingHorizontal: SPACING.sm, backgroundColor: COLORS.surface, marginBottom: SPACING.md }}>
            <Ionicons name="search-sharp" size={19} color={COLORS.textMuted} />
            <TextInput
              maxLength={160}
              value={searchQuery}
              onChangeText={(value) => onSearchChange(sanitizeUnsupportedTextInput(value, searchQuery))}
              placeholder={t("Search customer, task, order, or serial")}
              placeholderTextColor={COLORS.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              onSubmitEditing={Keyboard.dismiss}
              style={{ flex: 1, color: COLORS.textPrimary, marginLeft: SPACING.xs, paddingVertical: SPACING.xs, fontSize: FONT.md }}
              accessibilityLabel={t("Search work orders")}
            />
            {searchQuery ? (
              <TouchableOpacity onPress={() => onSearchChange("")} hitSlop={10} accessibilityLabel={t("Clear work order search")}>
                <Ionicons name="close-circle-sharp" size={20} color={COLORS.textMuted} />
              </TouchableOpacity>
            ) : null}
          </View>

          <Text style={{ color: COLORS.textPrimary, fontWeight: FONT.black, marginBottom: SPACING.xs }}>{t("Work status")}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs, marginBottom: SPACING.md }}>
            {WORK_FILTERS.map((status) => {
              const active = statusFilter === status.key;
              const count = status.key === "all"
                ? tasks.length
                : tasks.filter((task) => STATUS_GROUPS[status.key]?.has(taskStatusKey(task.status)) || taskStatusKey(task.status) === status.key).length;
              return (
                <TouchableOpacity
                  key={status.key}
                  onPress={() => onStatusChange(status.key)}
                  activeOpacity={0.78}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={{ minHeight: 44, flexDirection: "row", alignItems: "center", borderRadius: RADIUS.full, borderWidth: 2, borderColor: active ? COLORS.tech : COLORS.border, backgroundColor: active ? COLORS.tech : COLORS.surface, paddingHorizontal: SPACING.sm + 2, gap: 6 }}
                >
                  <Text style={{ color: active ? COLORS.surface : COLORS.textPrimary, fontWeight: FONT.bold }}>{t(status.label)}</Text>
                  <View style={{ minWidth: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: active ? "rgba(255,255,255,0.2)" : COLORS.surfaceAlt }}>
                    <Text style={{ color: active ? COLORS.surface : COLORS.textSecondary, fontSize: 11, fontWeight: FONT.bold }}>{count}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={{ color: COLORS.textPrimary, fontWeight: FONT.black, marginBottom: SPACING.xs }}>{t("Priority")}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs, marginBottom: SPACING.md }}>
            {PRIORITY_FILTERS.map((priority) => {
              const active = priorityFilter === priority.key;
              return (
                <TouchableOpacity
                  key={priority.key}
                  onPress={() => onPriorityChange(priority.key)}
                  activeOpacity={0.78}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={{ minHeight: 44, justifyContent: "center", borderRadius: RADIUS.full, borderWidth: 2, borderColor: active ? COLORS.tech : COLORS.border, backgroundColor: active ? COLORS.tech : COLORS.surface, paddingHorizontal: SPACING.sm + 4 }}
                >
                  <Text style={{ color: active ? COLORS.surface : COLORS.textSecondary, fontWeight: active ? FONT.black : FONT.bold }}>{t(priority.label)}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={{ flexDirection: "row", gap: SPACING.sm }}>
            <TechButton title={t("Clear")} onPress={clearFilters} variant="secondary" style={{ flex: 1 }} />
            <TechButton title={t("Show results")} onPress={closeSheet} style={{ flex: 1 }} />
          </View>
          </KeyboardAwareScrollView>
        </Pressable>
      </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export default function TasksScreen() {
  const router = useRouter();
  const { t, language } = useInterfaceLanguage();
  const params = useLocalSearchParams();
  const routeFilters = workOrderRouteFilters(params);
  const { current } = useUserContext();
  const [tasks, setTasks] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [statusFilter, setStatusFilter] = useState(routeFilters.status);
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState(routeFilters.search);
  const [filterVisible, setFilterVisible] = useState(false);
  const [page, setPage] = useState(1);
  const [scheduleFilter, setScheduleFilter] = useState(routeFilters.schedule);

  React.useEffect(() => {
    setStatusFilter(routeFilters.status);
    setScheduleFilter(routeFilters.schedule);
    setSearchQuery(routeFilters.search);
  }, [routeFilters.status, routeFilters.schedule, routeFilters.search]);

  const refresh = ({ isCurrent = () => true } = {}) => {
    if (!current?.id) return;
    return getTasksByTechnician(current.id, { display: true })
      .then((all) => {
        if (isCurrent()) setTasks(sortTechnicianWorkOrders(all));
      })
      .finally(() => { if (isCurrent()) setLoaded(true); });
  };
  useFocusEffect(
    React.useCallback(() => {
      if (!current?.id) return;
      let active = true;
      let liveSettled = false;
      getTasksByTechnician(current.id, { sync: false })
        .then((all) => {
          if (!active || liveSettled) return;
          setTasks(sortTechnicianWorkOrders(all));
          if (all.length) setLoaded(true);
        })
        .catch(() => {});
      const stop = startLiveRefresh(async (options) => { await refresh(options); liveSettled = true; });
      return () => {
        active = false;
        stop();
      };
    }, [current]),
  );

  const baseFilteredTasks = useMemo(
    () => tasks.filter((task) => {
      const normalizedStatus = taskStatusKey(task.status);
      const statusMatch = statusFilter === "all" || STATUS_GROUPS[statusFilter]?.has(normalizedStatus) || normalizedStatus === statusFilter;
      const priorityMatch = priorityFilter === "all" || taskPriorityKey(task.priority) === priorityFilter;
      return statusMatch && priorityMatch && taskMatchesQuery(task, searchQuery);
    }),
    [tasks, statusFilter, priorityFilter, searchQuery],
  );
  const currentDate = manilaDateKey();
  const scheduleCounts = useMemo(() => countTasksByScheduleWindow(baseFilteredTasks, currentDate), [baseFilteredTasks, currentDate]);
  const filteredTasks = useMemo(
    () => baseFilteredTasks.filter((task) => taskMatchesScheduleWindow(task, scheduleFilter, currentDate)),
    [baseFilteredTasks, scheduleFilter, currentDate],
  );
  const activeFilterCount = Number(scheduleFilter !== "today") + Number(statusFilter !== "all") + Number(priorityFilter !== "all") + Number(Boolean(searchQuery.trim()));
  const totalPages = Math.max(1, Math.ceil(filteredTasks.length / PAGE_SIZE));
  const visibleTasks = useMemo(
    () => filteredTasks.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filteredTasks, page],
  );

  React.useEffect(() => setPage(1), [scheduleFilter, statusFilter, priorityFilter, searchQuery]);
  React.useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const renderItem = ({ item }) => (
    <Card
      style={{
        marginBottom: SPACING.sm,
        borderLeftWidth: 4,
        borderLeftColor: workOrderStatusPresentation(item.status).color,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          marginBottom: SPACING.xs,
        }}
      >
        <Text
          style={{
            fontWeight: FONT.black,
            color: COLORS.textPrimary,
            flex: 1,
            paddingRight: SPACING.sm,
          }}
        >
          {item.title || item.issueType || "Work Order"}
        </Text>
        <StatusChip label={t(workOrderStatusPresentation(item.status).label)} color={workOrderStatusPresentation(item.status).color} />
      </View>
      <View style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: SPACING.xs, borderRadius: RADIUS.full, paddingHorizontal: SPACING.sm, paddingVertical: 5, backgroundColor: priorityPresentation(item.priority).background, marginBottom: SPACING.xs }} accessibilityLabel={t(priorityPresentation(item.priority).label)}>
        <Ionicons name={priorityPresentation(item.priority).icon} size={15} color={priorityPresentation(item.priority).color} />
        <Text style={{ color: priorityPresentation(item.priority).color, fontWeight: FONT.bold, fontSize: FONT.sm }}>{t(priorityPresentation(item.priority).label)}</Text>
      </View>
      {!!item.customerName && (
        <IconRow
          icon="person-sharp"
          title={item.customerName}
          subtitle={item.address || t("No address")}
          color={COLORS.tech}
          style={{ paddingVertical: SPACING.xs }}
        />
      )}
      {!!item.scheduledDate && (
        <IconRow
          icon="calendar-sharp"
          title={`${t(item.scheduledDate === manilaDateKey() ? "Today" : "Scheduled")}${item.timeSlot ? ` · ${item.timeSlot}` : ""}`}
          subtitle={item.scheduledDate}
          color={COLORS.warning}
          style={{ paddingVertical: SPACING.xs }}
        />
      )}
      {taskStatusKey(item.status) === "completed" ? <IconRow
        icon="checkmark-done-sharp"
        title={t("Completed work")}
        subtitle={item.completedAt ? `${t("Finished")} ${new Date(item.completedAt).toLocaleString(language === "Filipino" ? "fil-PH" : "en-PH", { dateStyle: "medium", timeStyle: "short" })}` : t("Completion time was not recorded")}
        color={COLORS.success}
        style={{ paddingVertical: SPACING.xs }}
      /> : null}
      <IconRow
        icon="person-sharp"
        title={t("Assigned technician")}
        subtitle={item.assignedTechnicianName || t("Technician not recorded")}
        color={COLORS.tech}
        style={{ paddingVertical: SPACING.xs }}
      />
      {(item.customerPhone || item.schedule?.driverName) ? <IconRow
        icon="call-sharp"
        title={item.customerPhone || t("Contact not recorded")}
        subtitle={item.schedule?.driverName ? `${t("Driver")}: ${item.schedule.driverName}` : t("No driver assigned")}
        color={COLORS.success}
        style={{ paddingVertical: SPACING.xs }}
      /> : null}
      {item.scheduleDetails ? <IconRow
        icon="briefcase-sharp"
        title={item.scheduleDetails.workDescription || item.issueType || t("Assigned work")}
        subtitle={[item.scheduleDetails.paymentMethod, item.scheduleDetails.paymentStatus].filter(Boolean).join(" · ") || t("Payment details not recorded")}
        color={COLORS.warning}
        style={{ paddingVertical: SPACING.xs }}
      /> : null}
      {item.schedule?.notes ? <View style={{ marginTop: SPACING.xs, padding: SPACING.sm, borderRadius: RADIUS.md, backgroundColor: COLORS.surfaceAlt }}><Text style={{ color: COLORS.textSecondary, fontSize: FONT.sm, fontWeight: FONT.bold }}>{t("Admin schedule note")}</Text><Text style={{ color: COLORS.textPrimary, marginTop: 4, lineHeight: 19 }}>{item.schedule.notes}</Text></View> : null}
      {getTaskSerials(item).length > 0 && (
        <IconRow
          icon="qr-code-sharp"
          title={`${getTaskSerials(item).length} ${t(getTaskSerials(item).length === 1 ? "assigned unit" : "assigned units")}`}
          subtitle={getTaskSerials(item).join(", ")}
          color={COLORS.success}
          style={{ paddingVertical: SPACING.xs }}
        />
      )}
      <View style={{ marginTop: SPACING.sm }}>
        <TechButton
          title={t("Open Work Order")}
          onPress={() => router.push(`/technician/task/${item.id}/information`)}
          size="sm"
          variant="secondary"
          leftIcon={<Ionicons name="information-circle-sharp" size={16} color={COLORS.tech} />}
        />
        {item.status === TASK_STATUS.PENDING ? <Text style={{ color: COLORS.warning, fontSize: FONT.sm, marginTop: SPACING.sm }}>{t("This work order is assigned but cannot be started until Admin dispatches it.")}</Text> : null}
      </View>
    </Card>
  );

  return (
    <TechnicianScreen
      title={t("My Work Orders")}
      subtitle={t("Review Admin-activated installation and service work")}
      icon="clipboard-sharp"
      scroll={false}
    >
      <ScrollView
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
      >
        <View>
          <TechHero
            eyebrow={t("Work Order Board")}
            title={scheduleFilter === "today" ? `${filteredTasks.length} ${t(filteredTasks.length === 1 ? "job today" : "jobs today")}` : `${filteredTasks.length} ${t(filteredTasks.length === 1 ? "work order to view" : "work orders to view")}`}
            subtitle={activeFilterCount ? `${filteredTasks.length} ${t(filteredTasks.length === 1 ? "matching work order" : "matching work orders")}. ${activeFilterCount} ${t(activeFilterCount === 1 ? "filter applied" : "filters applied")}.` : t("Live Admin assignments, customer details, schedule notes, and work-order status.")}
            icon="map-sharp"
          />
          <View style={{ flexDirection: "row", gap: SPACING.xs, marginBottom: SPACING.md }}>
            {SCHEDULE_FILTERS.map((filter) => {
              const active = scheduleFilter === filter.key;
              return <TouchableOpacity key={filter.key} onPress={() => setScheduleFilter(filter.key)} accessibilityRole="tab" accessibilityLabel={`${t(filter.label)}: ${scheduleCounts[filter.key]}`} accessibilityState={{ selected: active }} style={{ flex: 1, minWidth: 0, minHeight: 58, justifyContent: "center", alignItems: "center", paddingHorizontal: SPACING.xs, borderRadius: RADIUS.md, borderWidth: 2, borderColor: active ? COLORS.tech : COLORS.border, backgroundColor: active ? COLORS.tech : COLORS.surface }}><Text numberOfLines={2} style={{ color: active ? COLORS.surface : COLORS.textPrimary, fontWeight: FONT.black, fontSize: FONT.sm, textAlign: "center" }}>{t(filter.label)}</Text><Text style={{ color: active ? COLORS.surface : COLORS.textSecondary, fontSize: FONT.sm, fontWeight: FONT.bold }}>{scheduleCounts[filter.key]}</Text></TouchableOpacity>;
            })}
          </View>
          <Card
            onPress={() => setFilterVisible(true)}
            accessibilityLabel={t("Open work order filters")}
            style={{ marginBottom: SPACING.md, padding: SPACING.sm + 4 }}
          >
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <View style={{ width: 38, height: 38, borderRadius: RADIUS.md, backgroundColor: COLORS.techLight, alignItems: "center", justifyContent: "center", marginRight: SPACING.sm }}>
                <Ionicons name="options-sharp" size={20} color={COLORS.tech} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: COLORS.textPrimary, fontWeight: FONT.black }}>{t("Filter work orders")}</Text>
                <Text style={{ color: COLORS.textSecondary, fontSize: FONT.sm, marginTop: 2 }}>
                  {activeFilterCount === 0 ? `${tasks.length} ${t(tasks.length === 1 ? "assigned work order" : "assigned work orders")}. ${t("Latest activity appears first.")}` : `${filteredTasks.length} ${t("matching")} - ${activeFilterCount} ${t(activeFilterCount === 1 ? "filter applied" : "filters applied")}`}
                </Text>
              </View>
              <View style={{ minWidth: 30, height: 26, borderRadius: RADIUS.full, backgroundColor: activeFilterCount ? COLORS.tech : COLORS.surfaceAlt, alignItems: "center", justifyContent: "center", paddingHorizontal: 6, marginRight: SPACING.xs }}>
                <Text style={{ color: activeFilterCount ? COLORS.surface : COLORS.textSecondary, fontSize: FONT.sm, fontWeight: FONT.black }}>{filteredTasks.length}</Text>
              </View>
              <Ionicons name="chevron-forward-sharp" size={20} color={COLORS.textMuted} />
            </View>
          </Card>
        </View>
        {!loaded ? <LoadingSkeleton label={t("Loading…")} /> : visibleTasks.length === 0 ? (
          <EmptyState
            title={t(tasks.length ? "No matching work orders" : "No work orders assigned")}
            message={t(tasks.length ? "Try clearing or changing the current filters." : "Assigned service work will appear here.")}
            icon="clipboard-sharp"
            iconColor={COLORS.tech}
            action={tasks.length ? (
              <TechButton
                title={t("Clear Filters")}
                onPress={() => {
                  setStatusFilter("all");
                  setPriorityFilter("all");
                  setSearchQuery("");
                  setScheduleFilter("today");
                }}
              />
            ) : null}
          />
        ) : visibleTasks.map((item, index) => (
          <View key={`${String(item.id || item.taskCode || "work-order")}:${index}`}>
            {renderItem({ item })}
          </View>
        ))}
        {filteredTasks.length > PAGE_SIZE ? (
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACING.sm, paddingTop: SPACING.sm }}>
            <TechButton title={t("Previous")} size="sm" variant="secondary" disabled={page === 1} onPress={() => setPage((currentPage) => Math.max(1, currentPage - 1))} style={{ flex: 1 }} />
            <Text style={{ color: COLORS.textSecondary, fontSize: FONT.sm, fontWeight: FONT.bold }}>{`${t("Page")} ${page} ${t("of")} ${totalPages}`}</Text>
            <TechButton title={t("Next")} size="sm" disabled={page === totalPages} onPress={() => setPage((currentPage) => Math.min(totalPages, currentPage + 1))} style={{ flex: 1 }} />
          </View>
        ) : null}
      </ScrollView>
      <FilterSheet
        visible={filterVisible}
        onClose={() => setFilterVisible(false)}
        statusFilter={statusFilter}
        priorityFilter={priorityFilter}
        searchQuery={searchQuery}
        onStatusChange={setStatusFilter}
        onPriorityChange={setPriorityFilter}
        onSearchChange={setSearchQuery}
        tasks={tasks}
      />
    </TechnicianScreen>
  );
}
