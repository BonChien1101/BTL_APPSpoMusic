import React from "react";
import { Modal, View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { COLORS } from "../../config/theme";
import { useLibrary } from "./LibraryContext";

export default function SettingsModal() {
  const { currentUser, settingsVisible, closeSettings, logout } = useLibrary();

  const handleLogout = async () => {
    closeSettings();
    await logout();
  };

  return (
    <Modal visible={settingsVisible} transparent animationType="slide" onRequestClose={closeSettings}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.topRow}>
            <Text style={styles.title}>Cài đặt tài khoản</Text>
            <TouchableOpacity onPress={closeSettings}>
              <Ionicons name="close" size={24} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          <View style={styles.profileBox}>
            <Ionicons name="person-circle" size={44} color={COLORS.primary} />
            <View style={{ marginLeft: 12 }}>
              <Text style={styles.name}>{currentUser?.fullName || "Người dùng"}</Text>
              <Text style={styles.uname}>@{currentUser?.username || "demo"}</Text>
            </View>
          </View>

          <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
            <Ionicons name="log-out-outline" size={20} color="#FFF" />
            <Text style={styles.logoutText}>Đăng xuất tài khoản</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: COLORS.overlay, justifyContent: "flex-end" },
  sheet: {
    backgroundColor: COLORS.card,
    padding: 22,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  topRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 16 },
  title: { color: COLORS.textPrimary, fontSize: 18, fontWeight: "800" },
  profileBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.background,
    padding: 14,
    borderRadius: 14,
    marginBottom: 18,
  },
  name: { color: COLORS.textPrimary, fontSize: 16, fontWeight: "700" },
  uname: { color: COLORS.textSecondary, fontSize: 13, marginTop: 2 },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.danger,
    paddingVertical: 13,
    borderRadius: 12,
    gap: 8,
  },
  logoutText: { color: "#FFF", fontWeight: "800", fontSize: 14 },
});

