import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  Switch,
  TextInput,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Updates from "expo-updates";
import { Ionicons } from "@expo/vector-icons";
import { COLORS } from "../../config/theme";
import {
  BASE_URL,
  getActiveServerUrl,
  hydrateServerUrl,
  refreshMusicEngineConfig,
  setCustomServerUrl,
} from "../../config/api";
import { useLibrary } from "./LibraryContext";
import { usePlayer } from "../player/PlayerContext";

const SEARCH_HISTORY_KEY = "@spomusic:search_history";
const SPEED_OPTIONS = [0.75, 1.0, 1.25, 1.5];
const SLEEP_PRESETS = [
  { label: "5 phút", minutes: 5 },
  { label: "15 phút", minutes: 15 },
  { label: "30 phút", minutes: 30 },
  { label: "60 phút", minutes: 60 },
];

function formatCountdown(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
}

export default function SettingsModal({ visible, onClose }) {
  const {
    currentUser,
    settingsVisible,
    closeSettings,
    updateProfileName,
    logout,
    offlineSongs,
    clearAllOffline,
  } = useLibrary();

  const isVisible = typeof visible === "boolean" ? visible : settingsVisible;
  const handleClose = onClose || closeSettings;

  const {
    backgroundPlay,
    setBackgroundPlay,
    autoPlayNext,
    setAutoPlayNext,
    infiniteRadio,
    setInfiniteRadio,
    vinylMode,
    setVinylMode,
    autoTranslateLyrics,
    setAutoTranslateLyrics,
    playbackRate,
    changePlaybackRate,
    sleepRemainingSec,
    sleepEndOfTrack,
    setSleepTimerMinutes,
    activateSleepAtEndOfTrack,
    cancelSleepTimer,
  } = usePlayer();

  const [displayName, setDisplayName] = useState(currentUser?.fullName || "");
  const [serverUrlInput, setServerUrlInput] = useState(getActiveServerUrl());
  const [serverStatus, setServerStatus] = useState(null);
  const [checkingOta, setCheckingOta] = useState(false);

  useEffect(() => {
    if (isVisible) {
      setDisplayName(currentUser?.fullName || "");
      hydrateServerUrl().then((url) => setServerUrlInput(url));
    }
  }, [isVisible, currentUser?.fullName]);

  const totalOfflineMB = (
    offlineSongs.reduce((acc, s) => acc + (s.sizeBytes || 0), 0) /
    (1024 * 1024)
  ).toFixed(1);

  const handleSaveName = async () => {
    try {
      await updateProfileName(displayName);
      Alert.alert("Đã lưu", "Cập nhật tên hiển thị thành công.");
    } catch (err) {
      Alert.alert("Thông báo", err.message);
    }
  };

  const handleSaveAndPingServer = async () => {
    setServerStatus("checking");
    try {
      const savedUrl = await setCustomServerUrl(serverUrlInput);
      setServerUrlInput(savedUrl);
      const resp = await fetch(`${savedUrl}/`);
      setServerStatus(resp.ok ? "online" : "offline");
    } catch (err) {
      setServerStatus("offline");
      if (err?.message?.includes("http")) {
        Alert.alert("Địa chỉ không hợp lệ", err.message);
      }
    }
  };

  const handleClearSearchHistory = async () => {
    await AsyncStorage.removeItem(SEARCH_HISTORY_KEY);
    Alert.alert("Hoàn tất", "Đã xóa lịch sử tìm kiếm.");
  };

  const handleManualOtaCheck = async () => {
    setCheckingOta(true);
    try {
      await refreshMusicEngineConfig().catch(() => { });

      if (!Updates.isEnabled) {
        Alert.alert(
          "Đã đồng bộ API nhạc",
          "Đã cập nhật cấu hình YouTube Music mới nhất. Tự động tải bản vá OTA hoạt động trên bản cài đặt APK / IPA chính thức."
        );
        return;
      }

      const check = await Updates.checkForUpdateAsync();
      if (check.isAvailable) {
        const fetched = await Updates.fetchUpdateAsync();
        if (fetched.isNew) {
          Alert.alert("Đã tải xong bản mới", "Ứng dụng sẽ tự làm mới để áp dụng cập nhật.", [
            { text: "Áp dụng ngay", onPress: () => Updates.reloadAsync().catch(() => { }) },
          ]);
          return;
        }
      }
      Alert.alert(
        "Đã mới nhất",
        "SpoMusic và cấu hình API nhạc trên máy bạn đều đang ở phiên bản mới nhất."
      );
    } catch (err) {
      const msg = String(err?.message || "");
      if (msg.toLowerCase().includes("expo go")) {
        Alert.alert(
          "Đã đồng bộ API nhạc",
          "Đã làm mới cấu hình YouTube Music. Trên Expo Go, ứng dụng tự tải bản mới mỗi lần mở lại dự án."
        );
      } else {
        Alert.alert("Không thể kiểm tra", msg || "Vui lòng thử lại sau.");
      }
    } finally {
      setCheckingOta(false);
    }
  };

  const handleClearOffline = () => {
    if (offlineSongs.length === 0) {
      Alert.alert("Thông báo", "Chưa có bài hát Offline nào trong máy.");
      return;
    }
    Alert.alert(
      "Xóa nhạc Offline",
      `Xóa toàn bộ ${offlineSongs.length} bài hát (${totalOfflineMB} MB)?`,
      [
        { text: "Hủy", style: "cancel" },
        {
          text: "Xóa hết",
          style: "destructive",
          onPress: async () => {
            await clearAllOffline();
            Alert.alert("Hoàn tất", "Đã giải phóng dung lượng Offline.");
          },
        },
      ]
    );
  };

  const hasSleepActive = sleepRemainingSec > 0 || sleepEndOfTrack;

  return (
    <Modal
      visible={isVisible}
      animationType="slide"
      transparent
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.sheet}>
          <View style={styles.headerRow}>
            <View style={styles.headerTitleWrap}>
              <Ionicons name="settings-sharp" size={22} color={COLORS.primary} />
              <Text style={styles.headerTitle}>Cài đặt</Text>
            </View>
            <TouchableOpacity onPress={handleClose} style={styles.closeBtn}>
              <Ionicons name="close" size={24} color={COLORS.textPrimary} />
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollBody}
          >
            <Text style={styles.sectionTitle}>TRÌNH PHÁT NHẠC</Text>
            <View style={styles.cardGroup}>
              <View style={styles.settingRow}>
                <View style={styles.settingTextCol}>
                  <Text style={styles.settingLabel}>Phát nhạc trong nền</Text>
                  <Text style={styles.settingDesc}>
                    Tiếp tục phát khi thoát ứng dụng hoặc tắt màn hình
                  </Text>
                </View>
                <Switch
                  value={backgroundPlay}
                  onValueChange={setBackgroundPlay}
                  trackColor={{ false: "#3E3E3E", true: COLORS.primary }}
                  thumbColor="#FFF"
                />
              </View>

              <View style={styles.divider} />

              <View style={styles.settingRow}>
                <View style={styles.settingTextCol}>
                  <Text style={styles.settingLabel}>Tự động chuyển bài</Text>
                  <Text style={styles.settingDesc}>
                    Tự phát bài kế tiếp trong danh sách khi hết nhạc
                  </Text>
                </View>
                <Switch
                  value={autoPlayNext}
                  onValueChange={setAutoPlayNext}
                  trackColor={{ false: "#3E3E3E", true: COLORS.primary }}
                  thumbColor="#FFF"
                />
              </View>

              <View style={styles.divider} />

              <View style={styles.settingRow}>
                <View style={styles.settingTextCol}>
                  <Text style={styles.settingLabel}>Đài phát Radio tự động</Text>
                  <Text style={styles.settingDesc}>
                    Tự nối thêm bài hát tương tự khi hết hàng đợi
                  </Text>
                </View>
                <Switch
                  value={infiniteRadio}
                  onValueChange={setInfiniteRadio}
                  trackColor={{ false: "#3E3E3E", true: COLORS.primary }}
                  thumbColor="#FFF"
                />
              </View>

              <View style={styles.divider} />

              <View style={styles.settingRow}>
                <View style={styles.settingTextCol}>
                  <Text style={styles.settingLabel}>Hiệu ứng đĩa than xoay</Text>
                  <Text style={styles.settingDesc}>
                    Hiển thị đĩa than quay tròn trên màn hình phát nhạc
                  </Text>
                </View>
                <Switch
                  value={vinylMode}
                  onValueChange={setVinylMode}
                  trackColor={{ false: "#3E3E3E", true: COLORS.primary }}
                  thumbColor="#FFF"
                />
              </View>

              <View style={styles.divider} />

              <View style={styles.settingRow}>
                <View style={styles.settingTextCol}>
                  <Text style={styles.settingLabel}>Tự động dịch lời bài hát</Text>
                  <Text style={styles.settingDesc}>
                    Tự hiển thị bản dịch tiếng Việt khi mở lời bài hát
                  </Text>
                </View>
                <Switch
                  value={autoTranslateLyrics}
                  onValueChange={setAutoTranslateLyrics}
                  trackColor={{ false: "#3E3E3E", true: COLORS.primary }}
                  thumbColor="#FFF"
                />
              </View>

              <View style={styles.divider} />

              <View style={styles.blockRow}>
                <Text style={styles.settingLabel}>Tốc độ phát</Text>
                <View style={styles.chipsRow}>
                  {SPEED_OPTIONS.map((rate) => {
                    const active = playbackRate === rate;
                    return (
                      <TouchableOpacity
                        key={rate}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() => changePlaybackRate(rate)}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {rate}x
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </View>

            <Text style={styles.sectionTitle}>HẸN GIỜ TẮT NHẠC</Text>
            <View style={styles.cardGroup}>
              <View style={styles.sleepStatusRow}>
                <Ionicons
                  name={hasSleepActive ? "moon" : "moon-outline"}
                  size={20}
                  color={hasSleepActive ? COLORS.primary : COLORS.textSecondary}
                />
                <Text
                  style={[
                    styles.sleepStatusText,
                    hasSleepActive && { color: COLORS.primary },
                  ]}
                >
                  {sleepEndOfTrack
                    ? "Tự dừng khi hết bài hiện tại"
                    : sleepRemainingSec > 0
                      ? `Tắt nhạc sau ${formatCountdown(sleepRemainingSec)}`
                      : "Đang tắt"}
                </Text>
                {hasSleepActive && (
                  <TouchableOpacity
                    style={styles.cancelSleepBtn}
                    onPress={cancelSleepTimer}
                  >
                    <Text style={styles.cancelSleepText}>Hủy</Text>
                  </TouchableOpacity>
                )}
              </View>

              <View style={styles.chipsRow}>
                {SLEEP_PRESETS.map((preset) => (
                  <TouchableOpacity
                    key={preset.minutes}
                    style={styles.chip}
                    onPress={() => setSleepTimerMinutes(preset.minutes)}
                  >
                    <Text style={styles.chipText}>{preset.label}</Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity
                  style={[styles.chip, sleepEndOfTrack && styles.chipActive]}
                  onPress={activateSleepAtEndOfTrack}
                >
                  <Text
                    style={[
                      styles.chipText,
                      sleepEndOfTrack && styles.chipTextActive,
                    ]}
                  >
                    Hết bài này
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <Text style={styles.sectionTitle}>LƯU TRỮ & KẾT NỐI</Text>
            <View style={styles.cardGroup}>
              <View style={styles.settingRow}>
                <View style={styles.settingTextCol}>
                  <Text style={styles.settingLabel}>Cập nhật tự động (OTA)</Text>
                  <Text style={styles.settingDesc}>
                    {Updates.updateId
                      ? `Bản vá #${Updates.updateId.slice(0, 8)} • Tự động qua đám mây`
                      : "Tự động tải giao diện & tính năng mới khi mở app"}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.saveNameBtn}
                  onPress={handleManualOtaCheck}
                  disabled={checkingOta}
                >
                  {checkingOta ? (
                    <ActivityIndicator size="small" color="#000" />
                  ) : (
                    <Text style={[styles.saveNameText, { paddingVertical: 8 }]}>Kiểm tra</Text>
                  )}
                </TouchableOpacity>
              </View>

              <View style={styles.divider} />

              <View style={styles.settingRow}>
                <View style={styles.settingTextCol}>
                  <Text style={styles.settingLabel}>Nhạc đã tải Offline</Text>
                  <Text style={styles.settingDesc}>
                    {offlineSongs.length} bài hát ({totalOfflineMB} MB)
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.dangerOutlineBtn}
                  onPress={handleClearOffline}
                >
                  <Text style={styles.dangerOutlineText}>Dọn dẹp</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.divider} />

              <View style={styles.settingRow}>
                <View style={styles.settingTextCol}>
                  <Text style={styles.settingLabel}>Lịch sử tìm kiếm</Text>
                  <Text style={styles.settingDesc}>
                    Xóa các từ khóa tìm kiếm đã lưu
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.secondarySmallBtn}
                  onPress={handleClearSearchHistory}
                >
                  <Text style={styles.secondarySmallText}>Xóa</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.divider} />

              <View style={styles.blockRow}>
                <Text style={styles.settingLabel}>Địa chỉ Server API</Text>
                <View style={styles.nameEditRow}>
                  <TextInput
                    style={styles.nameInput}
                    value={serverUrlInput}
                    onChangeText={setServerUrlInput}
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder={BASE_URL}
                    placeholderTextColor={COLORS.textSecondary}
                  />
                  <TouchableOpacity
                    style={styles.saveNameBtn}
                    onPress={handleSaveAndPingServer}
                  >
                    {serverStatus === "checking" ? (
                      <ActivityIndicator size="small" color="#000" />
                    ) : (
                      <Text style={styles.saveNameText}>Lưu & Test</Text>
                    )}
                  </TouchableOpacity>
                </View>
                {serverStatus === "online" && (
                  <Text style={styles.onlineBadge}>● Kết nối máy chủ thành công</Text>
                )}
                {serverStatus === "offline" && (
                  <Text style={styles.offlineBadge}>● Không kết nối được máy chủ</Text>
                )}
              </View>
            </View>

            <Text style={styles.sectionTitle}>TÀI KHOẢN (@{currentUser?.username})</Text>
            <View style={styles.cardGroup}>
              <Text style={styles.settingLabel}>Tên hiển thị</Text>
              <View style={styles.nameEditRow}>
                <TextInput
                  style={styles.nameInput}
                  value={displayName}
                  onChangeText={setDisplayName}
                  placeholder="Nhập tên hiển thị"
                  placeholderTextColor={COLORS.textSecondary}
                />
                <TouchableOpacity style={styles.saveNameBtn} onPress={handleSaveName}>
                  <Text style={styles.saveNameText}>Lưu</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={styles.logoutFullBtn}
                onPress={() => {
                  handleClose();
                  logout();
                }}
              >
                <Ionicons name="log-out-outline" size={18} color={COLORS.danger} />
                <Text style={styles.logoutFullText}>Đăng xuất</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: "flex-end",
  },
  sheet: {
    height: "88%",
    backgroundColor: COLORS.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: COLORS.border,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerTitleWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerTitle: {
    color: COLORS.textPrimary,
    fontSize: 19,
    fontWeight: "800",
  },
  closeBtn: {
    padding: 4,
  },
  scrollBody: {
    paddingHorizontal: 16,
    paddingBottom: 36,
  },
  sectionTitle: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.8,
    marginTop: 18,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  cardGroup: {
    backgroundColor: COLORS.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  settingTextCol: {
    flex: 1,
  },
  settingLabel: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: "600",
  },
  settingDesc: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginTop: 3,
    lineHeight: 17,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 12,
  },
  blockRow: {
    gap: 8,
  },
  chipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 6,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: COLORS.cardElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  chipText: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: "600",
  },
  chipTextActive: {
    color: "#000",
    fontWeight: "800",
  },
  sleepStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  sleepStatusText: {
    flex: 1,
    color: COLORS.textSecondary,
    fontSize: 14,
    fontWeight: "600",
  },
  cancelSleepBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: "rgba(233, 20, 41, 0.16)",
  },
  cancelSleepText: {
    color: COLORS.danger,
    fontSize: 12,
    fontWeight: "700",
  },
  dangerOutlineBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.danger,
  },
  dangerOutlineText: {
    color: COLORS.danger,
    fontSize: 12,
    fontWeight: "700",
  },
  secondarySmallBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: COLORS.cardElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
  },
  secondarySmallText: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: "600",
  },
  onlineBadge: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: "700",
    marginTop: 2,
  },
  offlineBadge: {
    color: COLORS.danger,
    fontSize: 12,
    fontWeight: "700",
    marginTop: 2,
  },
  nameEditRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 6,
  },
  nameInput: {
    flex: 1,
    height: 42,
    backgroundColor: COLORS.cardElevated,
    color: COLORS.textPrimary,
    borderRadius: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  saveNameBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 16,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  saveNameText: {
    color: "#000",
    fontWeight: "700",
    fontSize: 13,
  },
  logoutFullBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 14,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: "rgba(233, 20, 41, 0.12)",
  },
  logoutFullText: {
    color: COLORS.danger,
    fontSize: 14,
    fontWeight: "700",
  },
});
