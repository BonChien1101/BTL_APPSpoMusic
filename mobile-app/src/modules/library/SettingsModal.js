import React from "react";
import { Modal, View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { COLORS } from "../../config/theme";
import { useLibrary } from "./LibraryContext";

// Phân hệ 3 (Vinh): Khung hộp thoại Cài đặt tài khoản & ứng dụng
export default function SettingsModal() {
  const { settingsVisible, closeSettings } = useLibrary();

  return (
    <Modal visible={settingsVisible} transparent animationType="slide" onRequestClose={closeSettings}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <Text style={styles.title}>Cài đặt SpoMusic</Text>
          <TouchableOpacity onPress={closeSettings} style={styles.closeBtn}>
            <Text style={styles.closeText}>Đóng</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: COLORS.overlay, justifyContent: "flex-end" },
  sheet: { backgroundColor: COLORS.card, padding: 24, borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  title: { color: COLORS.textPrimary, fontSize: 18, fontWeight: "800", marginBottom: 16 },
  closeBtn: { backgroundColor: COLORS.primary, paddingVertical: 12, borderRadius: 10, alignItems: "center" },
  closeText: { color: COLORS.onPrimary, fontWeight: "700" },
});

