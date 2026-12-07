import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { COLORS } from "../../config/theme";
import { useLibrary } from "./LibraryContext";

// Phân hệ 3 (Vinh): Khung màn hình Đăng nhập & Đăng ký
export default function AuthScreen() {
  const { loginDemo } = useLibrary();

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.brand}>SpoMusic</Text>
      <Text style={styles.sub}>Đăng nhập để đồng bộ danh sách nhạc cá nhân</Text>
      <TouchableOpacity style={styles.btn} onPress={loginDemo}>
        <Text style={styles.btnText}>Vào ứng dụng</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background, alignItems: "center", justifyContent: "center", padding: 24 },
  brand: { fontSize: 32, fontWeight: "800", color: COLORS.primary },
  sub: { fontSize: 14, color: COLORS.textSecondary, marginTop: 8, marginBottom: 24, textAlign: "center" },
  btn: { backgroundColor: COLORS.primary, paddingHorizontal: 28, paddingVertical: 14, borderRadius: 12 },
  btnText: { color: COLORS.onPrimary, fontWeight: "800", fontSize: 15 },
});

