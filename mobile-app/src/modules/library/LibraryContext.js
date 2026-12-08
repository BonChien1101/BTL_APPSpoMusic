import React, { createContext, useContext, useState, useCallback } from "react";

const LibraryContext = createContext(null);

export function LibraryProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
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

  const createPlaylist = useCallback(async (name) => {
    const newPl = { id: `pl_${Date.now()}`, name, songs: [], createdAt: new Date().toISOString() };
    setPlaylists((prev) => [newPl, ...prev]);
    return newPl;
  }, []);

  const deletePlaylist = useCallback(async (id) => {
    setPlaylists((prev) => prev.filter((p) => p.id !== id));
  }, []);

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
        createPlaylist,
        deletePlaylist,
        addSongToPlaylist: async () => { },
        removeSongFromPlaylist: async () => { },
        downloadForOffline: async () => { },
        removeOffline: async () => { },
        clearAllOffline: async () => { },
        updateProfileName: async (name) =>
          setCurrentUser((prev) => (prev ? { ...prev, fullName: name } : prev)),
      }}
    >
      {children}
    </LibraryContext.Provider>
  );
}

export function useLibrary() {
  return useContext(LibraryContext);
}

