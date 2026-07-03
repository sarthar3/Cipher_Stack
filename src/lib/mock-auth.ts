import { useEffect, useState } from "react";

export type MockUser = {
  githubId: string;
  name: string;
  login: string;
  email: string;
  avatar: string;
};

const KEY = "cipherstack.user";

const DEMO_USER: MockUser = {
  githubId: "12345678",
  name: "Alex Rivera",
  login: "alexrivera",
  email: "alex@cipherstack.dev",
  avatar: "https://avatars.githubusercontent.com/u/9919?v=4",
};

function read(): MockUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as MockUser) : null;
  } catch {
    return null;
  }
}

export function useMockAuth() {
  const [user, setUser] = useState<MockUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setUser(read());
    setReady(true);
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) setUser(read());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const signIn = () => {
    window.localStorage.setItem(KEY, JSON.stringify(DEMO_USER));
    setUser(DEMO_USER);
  };
  const signOut = () => {
    window.localStorage.removeItem(KEY);
    setUser(null);
  };

  return { user, ready, signIn, signOut };
}
