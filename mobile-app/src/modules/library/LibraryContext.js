import React, { createContext, useContext, useState, useCallback } from "react";

const LibraryContext = createContext(null);

// Phân hệ 3 (Vinh): Khung quản lý tài khoản & thư viện cá nhân
export function LibraryProvider({ children }) {
  const [currentUser, setCurrentUser] = useState({ username: "sinhvien", fullName: "Thành viên nhóm" });
  const [favorites, setFavorites] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [settingsVisible, setSettingsVisible] = useState(false);

  const toggleFavorite = useCallback((song) => {
    if (!song?.videoId) return;
    setFavorites((prev) =>
      prev.some((s) => s.videoId === song.videoId)
        ? prev.filter((s) => s.videoId !== song.videoId)
        : [song, ...prev]
    );
  }, []);

  const isFavorite = useCallback(
    (videoId) => favorites.some((s) => s.videoId === videoId),
    [favorites]
  );

  return (
    <LibraryContext.Provider
      value={{
        currentUser,
        isAuthLoading: false,
        favorites,
        playlists,
        offlineSongs: [],
        downloadingMap: {},
        settingsVisible,
        openSettings: () => setSettingsVisible(true),
        closeSettings: () => setSettingsVisible(false),
        login: async (u) => setCurrentUser({ username: u, fullName: u }),
        register: async (name, u) => setCurrentUser({ username: u, fullName: name || u }),
        loginDemo: async () => setCurrentUser({ username: "demo", fullName: "Khách dùng thử" }),
        logout: async () => setCurrentUser(null),
        toggleFavorite,
        isFavorite,
        isOffline: () => false,
        createPlaylist: async () => {},
        deletePlaylist: async () => {},
        addSongToPlaylist: async () => {},
        removeSongFromPlaylist: async () => {},
        downloadForOffline: async () => {},
        removeOffline: async () => {},
        clearAllOffline: async () => {},
        updateProfileName: async () => {},
      }}
    >
      {children}
    </LibraryContext.Provider>
  );
}

export function useLibrary() {
  return useContext(LibraryContext);
}

