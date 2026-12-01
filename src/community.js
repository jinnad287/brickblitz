// ============================================================================
//  BrickBlitz Online & Community Service (Firebase Auth + Cloud Firestore)
// ============================================================================

import { firebaseConfig, isFirebaseConfigured } from './firebase-config.js';

const FB_VER = '11.4.0';

class CommunityService {
  constructor() {
    this.app = null;
    this.auth = null;
    this.db = null;
    this.sdk = null;
    this.user = null;
    this.profile = null;
    this.initialized = false;
    this.chatUnsub = null;
    this.leaderboardUnsub = null;
    this.onAuthUpdate = null;
  }

  isOnline() {
    return navigator.onLine !== false;
  }

  isReady() {
    return this.initialized && this.isOnline();
  }

  async init() {
    if (this.initialized) return true;
    if (!isFirebaseConfigured()) return false;
    if (!this.isOnline()) return false;

    try {
      const [appMod, authMod, fsMod] = await Promise.all([
        import(`https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js`),
        import(`https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js`),
        import(`https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js`),
      ]);

      this.sdk = { appMod, authMod, fsMod };
      this.app = appMod.initializeApp(firebaseConfig);
      this.auth = authMod.getAuth(this.app);
      this.db = fsMod.getFirestore(this.app);
      this.initialized = true;

      authMod.onAuthStateChanged(this.auth, async (user) => {
        this.user = user;
        this.profile = user ? await this.fetchUserProfile(user.uid) : null;
        if (this.onAuthUpdate) {
          this.onAuthUpdate(this.user, this.profile);
        }
      });

      return true;
    } catch (err) {
      console.error('Firebase init failed:', err);
      return false;
    }
  }

  async fetchUserProfile(uid) {
    if (!this.db || !this.sdk) return null;
    const { doc, getDoc } = this.sdk.fsMod;
    try {
      const snap = await getDoc(doc(this.db, 'users', uid));
      return snap.exists() ? snap.data() : null;
    } catch (_) {
      return null;
    }
  }

  async signUp(email, password) {
    await this.init();
    if (!this.auth) throw new Error('Firebase is not configured yet.');
    const { createUserWithEmailAndPassword } = this.sdk.authMod;
    const cred = await createUserWithEmailAndPassword(this.auth, email, password);
    this.user = cred.user;
    return cred.user;
  }

  async signIn(email, password) {
    await this.init();
    if (!this.auth) throw new Error('Firebase is not configured yet.');
    const { signInWithEmailAndPassword } = this.sdk.authMod;
    const cred = await signInWithEmailAndPassword(this.auth, email, password);
    this.user = cred.user;
    this.profile = await this.fetchUserProfile(cred.user.uid);
    return cred.user;
  }

  async signOut() {
    this.stopListeners();
    if (!this.auth) return;
    const { signOut } = this.sdk.authMod;
    await signOut(this.auth);
    this.user = null;
    this.profile = null;
  }

  validateUsernameFormat(raw) {
    const clean = (raw || '').trim();
    const valid = /^[a-zA-Z0-9_]{3,20}$/.test(clean);
    return { clean, lower: clean.toLowerCase(), valid };
  }

  getUsernameChangeAvailableAt(profile = this.profile) {
    const changedAt = profile?.usernameChangedAt;
    if (!changedAt) return null;
    const changedAtMs = typeof changedAt.toMillis === 'function'
      ? changedAt.toMillis()
      : new Date(changedAt).getTime();
    if (!Number.isFinite(changedAtMs)) return null;
    return new Date(changedAtMs + 7 * 24 * 60 * 60 * 1000);
  }

  async checkUsernameAvailable(raw) {
    const { clean, lower, valid } = this.validateUsernameFormat(raw);
    if (!valid) {
      return { available: false, reason: 'Use 3–20 letters, numbers, or _' };
    }
    if (!this.db) {
      return { available: false, reason: 'Firebase not connected' };
    }
    const { doc, getDoc } = this.sdk.fsMod;
    const snap = await getDoc(doc(this.db, 'usernames', lower));
    if (snap.exists()) {
      return { available: false, reason: `@${clean} is already taken` };
    }
    return { available: true, reason: `@${clean} is available!` };
  }

  async claimUsername(raw) {
    if (!this.user || !this.db) throw new Error('Must be signed in.');
    const { clean, lower, valid } = this.validateUsernameFormat(raw);
    if (!valid) throw new Error('Username must be 3–20 letters, numbers, or _.');

    const { doc, runTransaction, serverTimestamp } = this.sdk.fsMod;
    const usernameRef = doc(this.db, 'usernames', lower);
    const userRef = doc(this.db, 'users', this.user.uid);

    const localBlitz = parseInt(localStorage.getItem('brickblitz_hi_blitz') || '0', 10);
    const localMarathon = parseInt(localStorage.getItem('brickblitz_hi_marathon') || '0', 10);
    const bestScore = Math.max(localBlitz, localMarathon);

    await runTransaction(this.db, async (tx) => {
      const existing = await tx.get(usernameRef);
      if (existing.exists()) {
        throw new Error(`Username @${clean} is already taken.`);
      }
      tx.set(usernameRef, {
        uid: this.user.uid,
        username: clean,
        createdAt: serverTimestamp(),
      });
      tx.set(userRef, {
        uid: this.user.uid,
        username: clean,
        blitzHighScore: localBlitz,
        marathonHighScore: localMarathon,
        bestScore,
        updatedAt: serverTimestamp(),
      });
    });

    this.profile = await this.fetchUserProfile(this.user.uid);
    if (this.onAuthUpdate) {
      this.onAuthUpdate(this.user, this.profile);
    }
    return this.profile;
  }

  async changeUsername(raw) {
    if (!this.user || !this.db) throw new Error('Sign in to change your username.');
    const { clean, lower, valid } = this.validateUsernameFormat(raw);
    if (!valid) throw new Error('Username must be 3–20 letters, numbers, or _.');

    const { doc, runTransaction, serverTimestamp } = this.sdk.fsMod;
    const userRef = doc(this.db, 'users', this.user.uid);
    const nextUsernameRef = doc(this.db, 'usernames', lower);

    await runTransaction(this.db, async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) throw new Error('Player profile not found.');
      const currentProfile = userSnap.data();
      const currentUsername = currentProfile.username || '';
      const oldLower = currentUsername.toLowerCase();
      if (lower === oldLower) throw new Error('Choose a different username.');

      const oldUsernameRef = doc(this.db, 'usernames', oldLower);
      const [oldUsernameSnap, nextUsernameSnap] = await Promise.all([
        tx.get(oldUsernameRef),
        tx.get(nextUsernameRef),
      ]);
      if (!oldUsernameSnap.exists() || oldUsernameSnap.data().uid !== this.user.uid) {
        throw new Error('Your current username claim could not be verified.');
      }
      if (nextUsernameSnap.exists()) throw new Error(`Username @${clean} is already taken.`);

      const changedAt = this.getUsernameChangeAvailableAt(currentProfile);
      if (changedAt && Date.now() < changedAt.getTime()) {
        throw new Error(`You can change your username again on ${changedAt.toLocaleDateString()}.`);
      }

      tx.set(nextUsernameRef, {
        uid: this.user.uid,
        username: clean,
        createdAt: serverTimestamp(),
      });
      tx.delete(oldUsernameRef);
      tx.update(userRef, {
        username: clean,
        usernameChangedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    this.profile = await this.fetchUserProfile(this.user.uid);
    if (this.onAuthUpdate) this.onAuthUpdate(this.user, this.profile);
    return this.profile;
  }

  async syncHighScore(mode, score) {
    if (!this.isReady() || !this.user || !this.profile) return;
    const { doc, updateDoc, serverTimestamp } = this.sdk.fsMod;

    const currentBlitz = this.profile.blitzHighScore || 0;
    const currentMarathon = this.profile.marathonHighScore || 0;
    const nextBlitz = mode === 'blitz' ? Math.max(currentBlitz, score) : currentBlitz;
    const nextMarathon = mode === 'marathon' ? Math.max(currentMarathon, score) : currentMarathon;
    const nextBest = Math.max(nextBlitz, nextMarathon);

    if (nextBlitz === currentBlitz && nextMarathon === currentMarathon) return;

    try {
      await updateDoc(doc(this.db, 'users', this.user.uid), {
        blitzHighScore: nextBlitz,
        marathonHighScore: nextMarathon,
        bestScore: nextBest,
        updatedAt: serverTimestamp(),
      });
      this.profile.blitzHighScore = nextBlitz;
      this.profile.marathonHighScore = nextMarathon;
      this.profile.bestScore = nextBest;
    } catch (err) {
      console.warn('Score sync failed:', err);
    }
  }

  subscribeLeaderboard(category, onData) {
    if (!this.db || !this.sdk) return () => {};
    if (this.leaderboardUnsub) {
      this.leaderboardUnsub();
      this.leaderboardUnsub = null;
    }

    const field = category === 'blitz'
      ? 'blitzHighScore'
      : category === 'marathon'
        ? 'marathonHighScore'
        : 'bestScore';

    const { collection, query, orderBy, limit, onSnapshot } = this.sdk.fsMod;
    const q = query(collection(this.db, 'users'), orderBy(field, 'desc'), limit(25));
    this.leaderboardUnsub = onSnapshot(q, (snap) => {
      const rows = [];
      snap.forEach((d) => rows.push(d.data()));
      onData(rows);
    }, (err) => {
      console.warn('Leaderboard error:', err);
    });

    return this.leaderboardUnsub;
  }

  subscribeChat(onMessages) {
    if (!this.db || !this.sdk) return () => {};
    if (this.chatUnsub) {
      this.chatUnsub();
      this.chatUnsub = null;
    }

    const { collection, query, orderBy, limit, onSnapshot } = this.sdk.fsMod;
    const q = query(collection(this.db, 'chat'), orderBy('createdAt', 'desc'), limit(50));
    this.chatUnsub = onSnapshot(q, (snap) => {
      const msgs = [];
      snap.forEach((d) => msgs.push({ id: d.id, ...d.data() }));
      onMessages(msgs.reverse());
    }, (err) => {
      console.warn('Chat error:', err);
    });

    return this.chatUnsub;
  }

  async sendChatMessage(text) {
    if (!this.user || !this.profile) throw new Error('Sign in and pick a username first.');
    const clean = (text || '').trim();
    if (!clean) return;
    if (clean.length > 300) throw new Error('Message must be 300 characters or fewer.');

    const { collection, addDoc, serverTimestamp } = this.sdk.fsMod;
    await addDoc(collection(this.db, 'chat'), {
      uid: this.user.uid,
      username: this.profile.username,
      text: clean,
      createdAt: serverTimestamp(),
    });
  }

  stopListeners() {
    if (this.chatUnsub) {
      this.chatUnsub();
      this.chatUnsub = null;
    }
    if (this.leaderboardUnsub) {
      this.leaderboardUnsub();
      this.leaderboardUnsub = null;
    }
  }
}

export const community = new CommunityService();
