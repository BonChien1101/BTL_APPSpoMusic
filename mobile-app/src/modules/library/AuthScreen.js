import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Alert,
  StyleSheet,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { COLORS } from "../../config/theme";
import { useLibrary } from "./LibraryContext";

export default function AuthScreen() {
  const [mode, setMode] = useState("login");
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const { login, register, loginDemo } = useLibrary();

  const handleSubmit = async () => {
    if (!username.trim() || !password.trim()) {
      Alert.alert("Thiếu thông tin", "Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.");
      return;
    }
    if (mode === "login") {
      await login(username.trim(), password);
    } else {
      await register(fullName.trim(), username.trim(), password);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.logoCircle}>
        <Ionicons name="disc" size={44} color={COLORS.primary} />
      </View>
      <Text style={styles.brand}>SpoMusic</Text>
      <Text style={styles.sub}>Không gian âm nhạc cá nhân hóa của bạn</Text>

      <View style={styles.card}>
        <View style={styles.tabs}>
          <TouchableOpacity
            style={[styles.tab, mode === "login" && styles.tabActive]}
            onPress={() => setMode("login")}
          >
            <Text style={[styles.tabText, mode === "login" && styles.tabTextActive]}>Đăng nhập</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, mode === "register" && styles.tabActive]}
            onPress={() => setMode("register")}
          >
            <Text style={[styles.tabText, mode === "register" && styles.tabTextActive]}>Đăng ký</Text>
          </TouchableOpacity>
        </View>

        {mode === "register" && (
          <TextInput
            style={styles.input}
            placeholder="Họ và tên hiển thị"
            placeholderTextColor={COLORS.textSecondary}
            value={fullName}
            onChangeText={setFullName}
          />
        )}
        <TextInput
          style={styles.input}
          placeholder="Tên đăng nhập"
          placeholderTextColor={COLORS.textSecondary}
          autoCapitalize="none"
          value={username}
          onChangeText={setUsername}
        />
        <View style={styles.passRow}>
          <TextInput
            style={[styles.input, { flex: 1, marginBottom: 0, borderWidth: 0 }]}
            placeholder="Mật khẩu"
            placeholderTextColor={COLORS.textSecondary}
            secureTextEntry={!showPass}
            value={password}
            onChangeText={setPassword}
          />
          <TouchableOpacity onPress={() => setShowPass(!showPass)} style={{ paddingHorizontal: 12 }}>
            <Ionicons name={showPass ? "eye-off" : "eye"} size={20} color={COLORS.textSecondary} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.primaryBtn} onPress={handleSubmit}>
          <Text style={styles.primaryBtnText}>{mode === "login" ? "Đăng nhập" : "Tạo tài khoản"}</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.demoBtn} onPress={loginDemo}>
          <Text style={styles.demoText}>Trải nghiệm nhanh không cần tài khoản →</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background, justifyContent: "center", padding: 22 },
  logoCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: COLORS.card,
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: COLORS.primary,
  },
  brand: { color: COLORS.primary, fontSize: 30, fontWeight: "800", textAlign: "center", marginTop: 10 },
  sub: { color: COLORS.textSecondary, fontSize: 13, textAlign: "center", marginTop: 4, marginBottom: 22 },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tabs: { flexDirection: "row", backgroundColor: COLORS.background, borderRadius: 12, padding: 4, marginBottom: 16 },
  tab: { flex: 1, paddingVertical: 9, alignItems: "center", borderRadius: 9 },
  tabActive: { backgroundColor: COLORS.primary },
  tabText: { color: COLORS.textSecondary, fontWeight: "700", fontSize: 13 },
  tabTextActive: { color: COLORS.onPrimary },
  input: {
    backgroundColor: COLORS.background,
    color: COLORS.textPrimary,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 46,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  passRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.background,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 16,
  },
  primaryBtn: { backgroundColor: COLORS.primary, paddingVertical: 13, borderRadius: 12, alignItems: "center" },
  primaryBtnText: { color: COLORS.onPrimary, fontWeight: "800", fontSize: 15 },
  demoBtn: { marginTop: 14, alignItems: "center" },
  demoText: { color: COLORS.primary, fontSize: 13, fontWeight: "600" },
});

