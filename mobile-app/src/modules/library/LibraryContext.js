import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { authLoginApi, authRegisterApi } from "../../config/api";

const ACTIVE_USER_KEY = "@spomusic:active_user";
const LibraryContext = createContext(null);

export function LibraryProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [favorites, setFavorites] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [settingsVisible, setSettingsVisible] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(ACTIVE_USER_KEY)
      .then((raw) => {
        if (raw) setCurrentUser(JSON.parse(raw));
      })
      .finally(() => setIsAuthLoading(false));
  }, []);

  useEffect(() => {
    if (!currentUser?.username) {
      setFavorites([]);
      setPlaylists([]);
      return;
    }
    const uname = currentUser.username;
    Promise.all([
      AsyncStorage.getItem(`@spomusic:favs:${uname}`),
      AsyncStorage.getItem(`@spomusic:playlists:${uname}`),
    ]).then(([rawFavs, rawPls]) => {
      if (rawFavs) setFavorites(JSON.parse(rawFavs));
      if (rawPls) setPlaylists(JSON.parse(rawPls));
    });
  }, [currentUser?.username]);

  const login = useCallback(async (username, password) => {
    const res = await authLoginApi({ username, password });
    setCurrentUser(res.user);
    await AsyncStorage.setItem(ACTIVE_USER_KEY, JSON.stringify(res.user));
    if (Array.isArray(res.favorites)) {
      setFavorites(res.favorites);
      await AsyncStorage.setItem(`@spomusic:favs:${res.user.username}`, JSON.stringify(res.favorites));
    }
    if (Array.isArray(res.playlists)) {
      setPlaylists(res.playlists);
      await AsyncStorage.setItem(`@spomusic:playlists:${res.user.username}`, JSON.stringify(res.playlists));
    }
  }, []);

  const register = useCallback(async (fullName, username, password) => {
    const res = await authRegisterApi({ fullName, username, password });
    setCurrentUser(res.user);
    await AsyncStorage.setItem(ACTIVE_USER_KEY, JSON.stringify(res.user));
  }, []);

  const loginDemo = useCallback(async () => {
    const demo = { username: "demo", fullName: "Khách dùng thử" };
    setCurrentUser(demo);
    await AsyncStorage.setItem(ACTIVE_USER_KEY, JSON.stringify(demo));
  }, []);

  const logout = useCallback(async () => {
    setCurrentUser(null);
    await AsyncStorage.removeItem(ACTIVE_USER_KEY);
  }, []);

  const toggleFavorite = useCallback(
    async (song) => {
      if (!song?.videoId || !currentUser?.username) return;
      const next = favorites.some((s) => s.videoId === song.videoId)
        ? favorites.filter((s) => s.videoId !== song.videoId)
        : [song, ...favorites];
      setFavorites(next);
      await AsyncStorage.setItem(`@spomusic:favs:${currentUser.username}`, JSON.stringify(next));
    },
    [favorites, currentUser?.username]
  );

  const createPlaylist = useCallback(
    async (name) => {
      if (!currentUser?.username) return null;
      const newPl = { id: `pl_${Date.now()}`, name, songs: [], createdAt: new Date().toISOString() };
      const next = [newPl, ...playlists];
      setPlaylists(next);
      await AsyncStorage.setItem(`@spomusic:playlists:${currentUser.username}`, JSON.stringify(next));
      return newPl;
    },
    [playlists, currentUser?.username]
  );

  const deletePlaylist = useCallback(
    async (id) => {
      if (!currentUser?.username) return;
      const next = playlists.filter((p) => p.id !== id);
      setPlaylists(next);
      await AsyncStorage.setItem(`@spomusic:playlists:${currentUser.username}`, JSON.stringify(next));
    },
    [playlists, currentUser?.username]
  );

  return (
    <LibraryContext.Provider
      value={{
        currentUser,
        isAuthLoading,
        favorites,
        playlists,
        offlineSongs: [],
        downloadingMap: {},
        settingsVisible,
        openSettings: () => setSettingsVisible(true),
        closeSettings: () => setSettingsVisible(false),
        login,
        register,
        loginDemo,
        logout,
        toggleFavorite,
        isFavorite: (id) => favorites.some((s) => s.videoId === id),
        isOffline: () => false,
        createPlaylist,
        deletePlaylist,
        addSongToPlaylist: async () => { },
        removeSongFromPlaylist: async () => { },
        downloadForOffline: async () => { },
        removeOffline: async () => { },
        clearAllOffline: async () => { },
        updateProfileName: async () => { },
      }}
    >
      {children}
    </LibraryContext.Provider>
  );
}

export function useLibrary() {
  return useContext(LibraryContext);
}

