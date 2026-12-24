import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  authLoginApi,
  authRegisterApi,
  getUserSyncApi,
  putUserSyncApi,
} from "../../config/api";
import {
  getOfflineSongs,
  downloadSongToDevice,
  removeOfflineSongFromDevice,
} from "./OfflineManager";

const USERS_KEY = "@spomusic:accounts";
const ACTIVE_USER_KEY = "@spomusic:active_user";

const LibraryContext = createContext(null);

function sanitizeSongItem(song) {
  if (!song?.videoId) return null;
  const rawThumb = song.remoteThumbnail || song.thumbnail || "";
  const cleanThumb =
    typeof rawThumb === "string" && rawThumb.startsWith("http")
      ? rawThumb
      : `https://i.ytimg.com/vi/${song.videoId}/hqdefault.jpg`;

  return {
    videoId: song.videoId,
    title: song.title || "Bài hát",
    artist: song.artist || "Nghệ sĩ",
    duration: song.duration && song.duration !== "0:00" ? song.duration : "",
    thumbnail: cleanThumb,
  };
}
function mergeUniqueSongs(primary = [], secondary = []) {
  const map = new Map();
  for (const item of [...primary, ...secondary]) {
    const clean = sanitizeSongItem(item);
    if (!clean) continue;
    const existing = map.get(clean.videoId);
    if (!existing) {
      map.set(clean.videoId, clean);
    } else if (!existing.duration && clean.duration) {
      map.set(clean.videoId, { ...existing, duration: clean.duration });
    }
  }
  return Array.from(map.values());
}


function mergePlaylists(primary = [], secondary = []) {
  const map = new Map();
  for (const pl of [...primary, ...secondary]) {
    if (!pl?.id) continue;
    const cleanSongs = mergeUniqueSongs(Array.isArray(pl.songs) ? pl.songs : [], []);
    if (!map.has(pl.id)) {
      map.set(pl.id, {
        id: pl.id,
        name: pl.name || "Playlist",
        createdAt: pl.createdAt || "",
        songs: cleanSongs,
      });
    } else {
      const existing = map.get(pl.id);
      map.set(pl.id, {
        ...existing,
        songs: mergeUniqueSongs(existing.songs, cleanSongs),
      });
    }
  }
  return Array.from(map.values());
}

export function LibraryProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [settingsVisible, setSettingsVisible] = useState(false);

  const [favorites, setFavorites] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [offlineSongs, setOfflineSongs] = useState([]);
  const [downloadingMap, setDownloadingMap] = useState({});

  const userRef = useRef(null);
  const favoritesRef = useRef([]);
  const playlistsRef = useRef([]);
  const syncTimerRef = useRef(null);
  const pendingSyncRef = useRef(null);

  userRef.current = currentUser;
  favoritesRef.current = favorites;
  playlistsRef.current = playlists;

  const openSettings = useCallback(() => setSettingsVisible(true), []);
  const closeSettings = useCallback(() => setSettingsVisible(false), []);

  const scheduleCloudSync = useCallback((userObj, nextFavs, nextPls, nextName = null) => {
    if (!userObj?.username || !userObj?.token || userObj.username === "demo") return;

    pendingSyncRef.current = {
      username: userObj.username,
      token: userObj.token,
      fullName: nextName ?? userObj.fullName,
      favorites: nextFavs,
      playlists: nextPls,
    };

    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(() => {
      const payload = pendingSyncRef.current;
      pendingSyncRef.current = null;
      if (payload) {
        putUserSyncApi(payload).catch(() => { });
      }
    }, 600);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const [rawUser, savedOffline] = await Promise.all([
          AsyncStorage.getItem(ACTIVE_USER_KEY),
          getOfflineSongs(),
        ]);
        if (rawUser) setCurrentUser(JSON.parse(rawUser));
        setOfflineSongs(savedOffline);
      } catch (_) {
      } finally {
        setIsAuthLoading(false);
      }
    })();

    return () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const uname = currentUser?.username;
    if (!uname) {
      setFavorites([]);
      setPlaylists([]);
      return;
    }

    let cancelled = false;

    (async () => {
      let localFavs = [];
      let localPls = [];
      try {
        const [favRaw, plRaw] = await Promise.all([
          AsyncStorage.getItem(`@spomusic:favs:${uname}`),
          AsyncStorage.getItem(`@spomusic:playlists:${uname}`),
        ]);
        localFavs = mergeUniqueSongs(favRaw ? JSON.parse(favRaw) : [], []);
        localPls = mergePlaylists(plRaw ? JSON.parse(plRaw) : [], []);
        if (!cancelled) {
          setFavorites(localFavs);
          setPlaylists(localPls);
        }
      } catch (_) { }

      if (uname === "demo") return;

      try {
        if (currentUser?.token) {
          const remote = await getUserSyncApi(uname, currentUser.token);
          if (cancelled) return;

          const mergedFavs = mergeUniqueSongs(remote.favorites || [], localFavs);
          const mergedPls = mergePlaylists(remote.playlists || [], localPls);

          setFavorites(mergedFavs);
          setPlaylists(mergedPls);
          await Promise.all([
            AsyncStorage.setItem(`@spomusic:favs:${uname}`, JSON.stringify(mergedFavs)),
            AsyncStorage.setItem(`@spomusic:playlists:${uname}`, JSON.stringify(mergedPls)),
          ]);

          if (remote.user?.fullName && remote.user.fullName !== currentUser.fullName) {
            const nextSession = { ...currentUser, fullName: remote.user.fullName };
            setCurrentUser(nextSession);
            await AsyncStorage.setItem(ACTIVE_USER_KEY, JSON.stringify(nextSession));
          }

          if (
            mergedFavs.length !== (remote.favorites || []).length ||
            mergedPls.length !== (remote.playlists || []).length
          ) {
            scheduleCloudSync(currentUser, mergedFavs, mergedPls);
          }
        } else {
          const rawUsers = await AsyncStorage.getItem(USERS_KEY);
          const users = rawUsers ? JSON.parse(rawUsers) : [];
          const localAcc = users.find((u) => u.username === uname);
          if (localAcc?.password) {
            const migrated = await authRegisterApi({
              fullName: currentUser.fullName || localAcc.fullName || uname,
              username: uname,
              password: localAcc.password,
              favorites: localFavs,
              playlists: localPls,
            });
            if (!cancelled && migrated?.user?.token) {
              const upgradedSession = {
                username: migrated.user.username,
                fullName: migrated.user.fullName,
                createdAt: migrated.user.createdAt,
                token: migrated.user.token,
              };
              setCurrentUser(upgradedSession);
              await AsyncStorage.setItem(ACTIVE_USER_KEY, JSON.stringify(upgradedSession));
            }
          }
        }
      } catch (_) { }
    })();

    return () => {
      cancelled = true;
    };
  }, [currentUser?.username, currentUser?.token, scheduleCloudSync]);

  const saveLocalAccountCache = useCallback(async (accountRecord) => {
    try {
      const raw = await AsyncStorage.getItem(USERS_KEY);
      const users = raw ? JSON.parse(raw) : [];
      const filtered = users.filter((u) => u.username !== accountRecord.username);
      await AsyncStorage.setItem(USERS_KEY, JSON.stringify([...filtered, accountRecord]));
    } catch (_) { }
  }, []);

  const register = useCallback(
    async (fullName, username, password) => {
      const cleanUser = (username || "").trim().toLowerCase();
      const cleanName = (fullName || "").trim() || cleanUser;
      const cleanPass = (password || "").trim();

      if (cleanUser.length < 3 || !/^[a-z0-9_.-]+$/.test(cleanUser)) {
        throw new Error("Tên đăng nhập tối thiểu 3 ký tự (không dấu, không khoảng trắng).");
      }
      if (cleanPass.length < 4) {
        throw new Error("Mật khẩu phải từ 4 ký tự trở lên.");
      }

      try {
        const res = await authRegisterApi({
          fullName: cleanName,
          username: cleanUser,
          password: cleanPass,
          favorites: [],
          playlists: [],
        });

        const session = {
          username: res.user.username,
          fullName: res.user.fullName,
          createdAt: res.user.createdAt,
          token: res.user.token,
        };

        const cleanFavs = mergeUniqueSongs(res.favorites || [], []);
        const cleanPls = mergePlaylists(res.playlists || [], []);

        await saveLocalAccountCache({ ...session, password: cleanPass });
        await Promise.all([
          AsyncStorage.setItem(ACTIVE_USER_KEY, JSON.stringify(session)),
          AsyncStorage.setItem(`@spomusic:favs:${session.username}`, JSON.stringify(cleanFavs)),
          AsyncStorage.setItem(`@spomusic:playlists:${session.username}`, JSON.stringify(cleanPls)),
        ]);

        setFavorites(cleanFavs);
        setPlaylists(cleanPls);
        setCurrentUser(session);
        return session;
      } catch (err) {
        if (!err.isNetworkError) {
          throw err;
        }

        const raw = await AsyncStorage.getItem(USERS_KEY);
        const users = raw ? JSON.parse(raw) : [];
        if (users.some((u) => u.username === cleanUser)) {
          throw new Error("Tên đăng nhập đã tồn tại trên thiết bị.");
        }

        const fallbackSession = {
          username: cleanUser,
          fullName: cleanName,
          createdAt: new Date().toISOString(),
          token: "",
        };
        await saveLocalAccountCache({ ...fallbackSession, password: cleanPass });
        await AsyncStorage.setItem(ACTIVE_USER_KEY, JSON.stringify(fallbackSession));
        setCurrentUser(fallbackSession);
        return fallbackSession;
      }
    },
    [saveLocalAccountCache]
  );

  const login = useCallback(
    async (username, password) => {
      const cleanUser = (username || "").trim().toLowerCase();
      const cleanPass = (password || "").trim();
      if (!cleanUser || !cleanPass) {
        throw new Error("Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.");
      }

      try {
        const res = await authLoginApi({ username: cleanUser, password: cleanPass });
        const session = {
          username: res.user.username,
          fullName: res.user.fullName,
          createdAt: res.user.createdAt,
          token: res.user.token,
        };

        const [localFavRaw, localPlRaw] = await Promise.all([
          AsyncStorage.getItem(`@spomusic:favs:${session.username}`),
          AsyncStorage.getItem(`@spomusic:playlists:${session.username}`),
        ]);
        const localFavs = localFavRaw ? JSON.parse(localFavRaw) : [];
        const localPls = localPlRaw ? JSON.parse(localPlRaw) : [];

        const mergedFavs = mergeUniqueSongs(res.favorites || [], localFavs);
        const mergedPls = mergePlaylists(res.playlists || [], localPls);

        await saveLocalAccountCache({ ...session, password: cleanPass });
        await Promise.all([
          AsyncStorage.setItem(ACTIVE_USER_KEY, JSON.stringify(session)),
          AsyncStorage.setItem(`@spomusic:favs:${session.username}`, JSON.stringify(mergedFavs)),
          AsyncStorage.setItem(
            `@spomusic:playlists:${session.username}`,
            JSON.stringify(mergedPls)
          ),
        ]);

        setFavorites(mergedFavs);
        setPlaylists(mergedPls);
        setCurrentUser(session);
        return session;
      } catch (err) {
        if (!err.isNetworkError && err.status !== 401) {
          throw err;
        }

        const raw = await AsyncStorage.getItem(USERS_KEY);
        const users = raw ? JSON.parse(raw) : [];
        const found = users.find((u) => u.username === cleanUser && u.password === cleanPass);
        if (!found) {
          throw new Error(err.message || "Tên đăng nhập hoặc mật khẩu không đúng.");
        }

        const session = {
          username: found.username,
          fullName: found.fullName,
          createdAt: found.createdAt,
          token: found.token || "",
        };
        await AsyncStorage.setItem(ACTIVE_USER_KEY, JSON.stringify(session));
        setCurrentUser(session);
        return session;
      }
    },
    [saveLocalAccountCache]
  );

  const loginDemo = useCallback(async () => {
    const session = {
      username: "demo",
      fullName: "Người Yêu Nhạc",
      createdAt: new Date().toISOString(),
      token: "",
    };
    await AsyncStorage.setItem(ACTIVE_USER_KEY, JSON.stringify(session));
    setCurrentUser(session);
  }, []);

  const updateProfileName = useCallback(
    async (newName) => {
      const clean = (newName || "").trim();
      if (!clean) throw new Error("Tên hiển thị không được để trống.");
      if (!userRef.current?.username) return;

      const updatedSession = { ...userRef.current, fullName: clean };
      setCurrentUser(updatedSession);
      await AsyncStorage.setItem(ACTIVE_USER_KEY, JSON.stringify(updatedSession));

      const raw = await AsyncStorage.getItem(USERS_KEY);
      const users = raw ? JSON.parse(raw) : [];
      await AsyncStorage.setItem(
        USERS_KEY,
        JSON.stringify(
          users.map((u) => (u.username === updatedSession.username ? { ...u, fullName: clean } : u))
        )
      );

      scheduleCloudSync(updatedSession, favoritesRef.current, playlistsRef.current, clean);
    },
    [scheduleCloudSync]
  );

  const logout = useCallback(async () => {
    setSettingsVisible(false);
    await AsyncStorage.removeItem(ACTIVE_USER_KEY);
    setCurrentUser(null);
  }, []);

  const isFavorite = useCallback(
    (videoId) => favorites.some((s) => s.videoId === videoId),
    [favorites]
  );

  const toggleFavorite = useCallback(
    async (song) => {
      const activeUser = userRef.current;
      if (!song?.videoId || !activeUser?.username) return;

      const cleanSong = sanitizeSongItem(song);
      const prevFavs = favoritesRef.current;
      const exists = prevFavs.some((s) => s.videoId === song.videoId);
      const updated = exists
        ? prevFavs.filter((s) => s.videoId !== song.videoId)
        : [cleanSong, ...prevFavs];

      favoritesRef.current = updated;
      setFavorites(updated);
      await AsyncStorage.setItem(
        `@spomusic:favs:${activeUser.username}`,
        JSON.stringify(updated)
      );
      scheduleCloudSync(activeUser, updated, playlistsRef.current);
    },
    [scheduleCloudSync]
  );

  const createPlaylist = useCallback(
    async (name) => {
      const clean = (name || "").trim();
      if (!clean) throw new Error("Tên playlist không được để trống.");
      const activeUser = userRef.current;
      if (!activeUser?.username) return null;

      const item = {
        id: `pl_${Date.now()}`,
        name: clean,
        createdAt: new Date().toISOString(),
        songs: [],
      };
      const updated = [item, ...playlistsRef.current];
      playlistsRef.current = updated;
      setPlaylists(updated);
      await AsyncStorage.setItem(
        `@spomusic:playlists:${activeUser.username}`,
        JSON.stringify(updated)
      );
      scheduleCloudSync(activeUser, favoritesRef.current, updated);
      return item;
    },
    [scheduleCloudSync]
  );

  const renamePlaylist = useCallback(
    async (playlistId, newName) => {
      const clean = (newName || "").trim();
      if (!clean) throw new Error("Tên playlist không được để trống.");
      const activeUser = userRef.current;
      if (!activeUser?.username) return;

      const updated = playlistsRef.current.map((pl) =>
        pl.id === playlistId ? { ...pl, name: clean } : pl
      );
      playlistsRef.current = updated;
      setPlaylists(updated);
      await AsyncStorage.setItem(
        `@spomusic:playlists:${activeUser.username}`,
        JSON.stringify(updated)
      );
      scheduleCloudSync(activeUser, favoritesRef.current, updated);
    },
    [scheduleCloudSync]
  );

  const deletePlaylist = useCallback(
    async (playlistId) => {
      const activeUser = userRef.current;
      if (!activeUser?.username) return;

      const updated = playlistsRef.current.filter((pl) => pl.id !== playlistId);
      playlistsRef.current = updated;
      setPlaylists(updated);
      await AsyncStorage.setItem(
        `@spomusic:playlists:${activeUser.username}`,
        JSON.stringify(updated)
      );
      scheduleCloudSync(activeUser, favoritesRef.current, updated);
    },
    [scheduleCloudSync]
  );

  const addSongToPlaylist = useCallback(
    async (playlistId, song) => {
      const activeUser = userRef.current;
      const cleanSong = sanitizeSongItem(song);
      if (!activeUser?.username || !cleanSong) {
        return { added: false, message: "Bài hát không hợp lệ." };
      }

      let added = false;
      const updated = playlistsRef.current.map((pl) => {
        if (pl.id !== playlistId) return pl;
        if (pl.songs.some((s) => s.videoId === cleanSong.videoId)) return pl;
        added = true;
        return { ...pl, songs: [...pl.songs, cleanSong] };
      });

      if (added) {
        playlistsRef.current = updated;
        setPlaylists(updated);
        await AsyncStorage.setItem(
          `@spomusic:playlists:${activeUser.username}`,
          JSON.stringify(updated)
        );
        scheduleCloudSync(activeUser, favoritesRef.current, updated);
        return { added: true, message: "Đã thêm vào playlist!" };
      }
      return { added: false, message: "Bài hát đã có trong playlist này." };
    },
    [scheduleCloudSync]
  );

  const removeSongFromPlaylist = useCallback(
    async (playlistId, videoId) => {
      const activeUser = userRef.current;
      if (!activeUser?.username) return;

      const updated = playlistsRef.current.map((pl) =>
        pl.id === playlistId
          ? { ...pl, songs: pl.songs.filter((s) => s.videoId !== videoId) }
          : pl
      );
      playlistsRef.current = updated;
      setPlaylists(updated);
      await AsyncStorage.setItem(
        `@spomusic:playlists:${activeUser.username}`,
        JSON.stringify(updated)
      );
      scheduleCloudSync(activeUser, favoritesRef.current, updated);
    },
    [scheduleCloudSync]
  );

  const isOfflineDownloaded = useCallback(
    (videoId) => offlineSongs.some((s) => s.videoId === videoId),
    [offlineSongs]
  );

  const downloadOffline = useCallback(async (song, existingStreamUrl = null) => {
    if (!song?.videoId) return;
    setDownloadingMap((prev) => ({ ...prev, [song.videoId]: 1 }));

    try {
      const { list } = await downloadSongToDevice(song, existingStreamUrl, (pct) => {
        setDownloadingMap((prev) => ({ ...prev, [song.videoId]: Math.max(1, pct) }));
      });
      setOfflineSongs(list);
      return true;
    } finally {
      setDownloadingMap((prev) => {
        const next = { ...prev };
        delete next[song.videoId];
        return next;
      });
    }
  }, []);

  const removeOffline = useCallback(async (videoId) => {
    const remaining = await removeOfflineSongFromDevice(videoId);
    setOfflineSongs(remaining);
  }, []);

  const clearAllOffline = useCallback(async () => {
    for (const item of offlineSongs) {
      await removeOfflineSongFromDevice(item.videoId);
    }
    setOfflineSongs([]);
  }, [offlineSongs]);

  const refreshOfflineList = useCallback(async () => {
    setOfflineSongs(await getOfflineSongs());
  }, []);

  return (
    <LibraryContext.Provider
      value={{
        currentUser,
        isAuthLoading,
        settingsVisible,
        openSettings,
        closeSettings,
        register,
        login,
        loginDemo,
        updateProfileName,
        logout,
        favorites,
        isFavorite,
        toggleFavorite,
        playlists,
        createPlaylist,
        renamePlaylist,
        deletePlaylist,
        addSongToPlaylist,
        removeSongFromPlaylist,
        offlineSongs,
        downloadingMap,
        isOfflineDownloaded,
        downloadOffline,
        removeOffline,
        clearAllOffline,
        refreshOfflineList,
      }}
    >
      {children}
    </LibraryContext.Provider>
  );
}

export function useLibrary() {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error("useLibrary must be used within LibraryProvider");
  return ctx;
}
