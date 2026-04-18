// App.jsx
import React, { useState, useEffect, useRef, useCallback } from 'react';
import './App.css';

// -------------------- MOCK DATABASE & INITIAL DATA --------------------
let store = {
  users: {
    student: { id: 1, username: 'student', password: 'pass', firstName: 'Aruzhan', lastName: 'Orazova', role: 'student', token: 'mock_jwt_student', shareConsent: false, totalSessions: 12, totalMinutes: 345, streak: 5 },
    counselor: { id: 2, username: 'counselor', password: 'pass', firstName: 'Sarah', lastName: 'Zhumabayeva', role: 'counselor', token: 'mock_jwt_counselor' },
    drmichael: { id: 3, username: 'drmichael', password: 'pass', firstName: 'Michael', lastName: 'Chen', role: 'counselor', token: 'mock_jwt_counselor2' }
  },
  counselors: [
    { id: 2, firstName: 'Sarah', lastName: 'Zhumabayeva', username: 'counselor', specialty: 'Anxiety & Depression', availability: 'Mon/Wed/Fri', sessions: [] },
    { id: 3, firstName: 'Michael', lastName: 'Chen', username: 'drmichael', specialty: 'Trauma & PTSD', availability: 'Tue/Thu', sessions: [] }
  ],
  sessions: [],
  bookings: [],
  chatMessages: {},
  messageQueue: {},
  auditLogs: [],
  notifications: []
};

function getChatKey(id1, id2) { 
  let ids = [id1, id2].sort((a,b)=>a-b); 
  return `chat_${ids[0]}_${ids[1]}`; 
}

function initDemoChats() {
  let key12 = getChatKey(1,2);
  if (!store.chatMessages[key12]) store.chatMessages[key12] = [
    { id: Date.now() + 1, senderId: 2, text: "Hello! I'm Dr. Sarah. How can I support you today?", timestamp: new Date(Date.now() - 86400000).toISOString() },
    { id: Date.now() + 2, senderId: 1, text: "Hi Dr. Sarah, I've been feeling anxious about exams.", timestamp: new Date(Date.now() - 82800000).toISOString() }
  ];
  let key13 = getChatKey(1,3);
  if (!store.chatMessages[key13]) store.chatMessages[key13] = [
    { id: Date.now() + 3, senderId: 3, text: "Hello, this is Dr. Michael. How are you today?", timestamp: new Date(Date.now() - 172800000).toISOString() }
  ];
  if (!store.chatMessages['ai_student']) store.chatMessages['ai_student'] = [
    { id: Date.now() + 4, senderId: 'ai', text: "Hello! I'm your AI psychologist. How are you feeling today? 💙", timestamp: new Date().toISOString() }
  ];
  for (let u of Object.values(store.users)) {
    if (!store.messageQueue[`user_${u.id}`]) store.messageQueue[`user_${u.id}`] = [];
  }
  store.messageQueue[`user_1`] = store.messageQueue[`user_1`] || [];
  store.messageQueue[`user_2`] = store.messageQueue[`user_2`] || [];
  store.messageQueue[`user_3`] = store.messageQueue[`user_3`] || [];
}

function initSessions() {
  if (store.sessions.length === 0) {
    const slotDefs = [
      { counselorId: 2, daysOffset: 2, hour: 10, room: "Wellness Center 201" },
      { counselorId: 2, daysOffset: 3, hour: 14, room: "Wellness Center 201" },
      { counselorId: 3, daysOffset: 2, hour: 13, room: "Wellness Center 105" },
      { counselorId: 3, daysOffset: 4, hour: 11, room: "Wellness Center 105" },
      { counselorId: 2, daysOffset: 5, hour: 9, room: "Wellness Center 201" }
    ];
    slotDefs.forEach((def, idx) => {
      let d = new Date();
      d.setDate(d.getDate() + def.daysOffset);
      d.setHours(def.hour, 0, 0, 0);
      let session = {
        id: 200 + idx,
        counselorId: def.counselorId,
        counselorName: store.counselors.find(c => c.id === def.counselorId).firstName + ' ' + store.counselors.find(c => c.id === def.counselorId).lastName,
        startTime: d.toISOString(),
        endTime: new Date(d.getTime() + 45*60000).toISOString(),
        roomNumber: def.room,
        status: "AVAILABLE"
      };
      store.sessions.push(session);
      let counselor = store.counselors.find(c => c.id === def.counselorId);
      if (counselor) counselor.sessions.push(session);
    });
    store.sessions[0].status = "BOOKED";
    store.bookings.push({ id: 1001, sessionId: store.sessions[0].id, studentId: 1, studentName: "Aruzhan Orazova", counselorId: 2, startTime: store.sessions[0].startTime, roomNumber: store.sessions[0].roomNumber, status: "BOOKED" });
    let student = store.users.student;
    student.totalSessions = store.bookings.filter(b => b.studentId === 1).length;
    student.totalMinutes = student.totalSessions * 45;
    student.streak = Math.min(5 + student.totalSessions, 30);
  }
}

initDemoChats();
initSessions();

// -------------------- HELPER FUNCTIONS --------------------
let toastTimeout = null;
function showToast(msg) {
  const existingToast = document.querySelector('.toast');
  if (existingToast) existingToast.remove();
  if (toastTimeout) clearTimeout(toastTimeout);
  
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.innerText = msg;
  document.body.appendChild(toast);
  toastTimeout = setTimeout(() => toast.remove(), 3000);
}

function addAuditLog(action, userId, details) {
  store.auditLogs.unshift({ id: Date.now(), timestamp: new Date().toISOString(), userId, action, details });
  if (store.auditLogs.length > 50) store.auditLogs.pop();
}

function addNotification(userId, title, message, type = 'info') {
  let notif = { id: Date.now(), userId, title, message, type, timestamp: new Date().toISOString(), read: false };
  store.notifications.unshift(notif);
  return notif;
}

function showCrisisNotification(message) {
  if (Notification.permission === 'granted') {
    new Notification('⚠️ MindBridge Crisis Alert', { body: message, icon: '🧠' });
  } else if (Notification.permission !== 'denied') {
    Notification.requestPermission().then(perm => {
      if (perm === 'granted') new Notification('⚠️ MindBridge Crisis Alert', { body: message });
    });
  }
  showToast(message);
}

// -------------------- MOCK API (all endpoints) --------------------
async function mockApi(endpoint, method, body, currentUser) {
  await new Promise(r => setTimeout(r, 250));
  
  // Student Authentication
  if (endpoint === '/student/authenticate') {
    let u = store.users[body.username];
    if (!u || u.password !== body.password || u.role !== 'student') throw new Error('Invalid credentials');
    addAuditLog('Login', u.id, `Student ${u.username} logged in`);
    addNotification(u.id, 'Welcome back', `Signed in as ${u.firstName}`, 'success');
    return { token: u.token, user: { id: u.id, username: u.username, firstName: u.firstName, lastName: u.lastName, role: u.role, totalSessions: u.totalSessions, totalMinutes: u.totalMinutes, streak: u.streak } };
  }
  
  // Counselor Authentication
  if (endpoint === '/counselor/authenticate') {
    let u = store.users[body.username];
    if (!u || u.password !== body.password || u.role !== 'counselor') throw new Error('Invalid credentials');
    addAuditLog('Login', u.id, `Counselor ${u.username} logged in`);
    addNotification(u.id, 'Welcome back', `Signed in as ${u.firstName}`, 'success');
    return { token: u.token, user: { id: u.id, username: u.username, firstName: u.firstName, lastName: u.lastName, role: u.role } };
  }
  
  // Registration
  if (endpoint === '/student/register' || endpoint === '/counselor/register') {
    if (store.users[body.username]) throw new Error('Username already exists');
    let newId = Date.now();
    let newUser = { 
      ...body, 
      id: newId, 
      role: endpoint.includes('student') ? 'student' : 'counselor', 
      token: `jwt_${body.username}`, 
      shareConsent: false, 
      totalSessions: 0, 
      totalMinutes: 0, 
      streak: 0 
    };
    store.users[body.username] = newUser;
    if (newUser.role === 'counselor') {
      store.counselors.push({ 
        id: newId, 
        firstName: body.firstName, 
        lastName: body.lastName, 
        username: body.username, 
        specialty: 'General', 
        availability: 'Flexible',
        sessions: [] 
      });
    }
    addAuditLog('Register', newId, `New ${newUser.role} registered: ${body.username}`);
    return { token: newUser.token };
  }
  
  // Update Student Profile
  if (endpoint === '/student/update') {
    let u = store.users[currentUser.username];
    if (u) { 
      u.firstName = body.firstName; 
      u.lastName = body.lastName; 
    }
    addAuditLog('Profile update', currentUser.id, 'Updated personal info');
    addNotification(currentUser.id, 'Profile updated', 'Your information has been changed', 'info');
    return { success: true };
  }
  
  // Get Student Sessions
  if (endpoint === '/student/sessions') {
    return store.bookings.filter(b => b.studentId === currentUser.id);
  }
  
  // Get Counselor Sessions
  if (endpoint === '/counselor/sessions') {
    return store.sessions.filter(s => s.counselorId === currentUser.id);
  }
  
  // Get All Counselors
  if (endpoint === '/counselor/all') {
    return store.counselors.map(c => ({ ...c, sessions: store.sessions.filter(s => s.counselorId === c.id) }));
  }
  
  // Get Counselor by ID
  if (endpoint.match(/^\/counselor\/\d+$/)) {
    let id = parseInt(endpoint.split('/').pop());
    let counselor = store.counselors.find(c => c.id === id);
    if (!counselor) throw new Error('Counselor not found');
    return { ...counselor, sessions: store.sessions.filter(s => s.counselorId === id) };
  }
  
  // Get Student Chat with Counselor
  if (endpoint.match(/^\/student\/chat\/\d+$/)) {
    let counselorId = parseInt(endpoint.split('/').pop());
    let key = getChatKey(currentUser.id, counselorId);
    let messages = (store.chatMessages[key] || []).map(m => ({
      id: m.id || Date.now(),
      text: m.text,
      date: m.timestamp,
      sender: m.senderId === currentUser.id ? false : true
    }));
    return messages;
  }
  
  // Get Counselor Chat with Student
  if (endpoint.match(/^\/counselor\/chat\/\d+$/)) {
    let studentId = parseInt(endpoint.split('/').pop());
    let key = getChatKey(currentUser.id, studentId);
    let messages = (store.chatMessages[key] || []).map(m => ({
      id: m.id || Date.now(),
      text: m.text,
      date: m.timestamp,
      sender: m.senderId === currentUser.id
    }));
    return messages;
  }
  
  // Create Session
  if (endpoint === '/session/create') {
    let newId = Date.now();
    let newSession = { 
      id: newId, 
      counselorId: currentUser.id, 
      counselorName: `${currentUser.firstName} ${currentUser.lastName}`, 
      startTime: body.startTime, 
      endTime: body.endTime, 
      roomNumber: body.roomNumber, 
      status: 'AVAILABLE' 
    };
    store.sessions.push(newSession);
    let counselor = store.counselors.find(c => c.id === currentUser.id);
    if (counselor) counselor.sessions.push(newSession);
    addNotification(currentUser.id, 'Session created', `New session on ${new Date(body.startTime).toLocaleString()}`, 'success');
    addAuditLog('Create session', currentUser.id, `Created session ${newId}`);
    return newSession;
  }
  
  // Book Session
  if (endpoint.startsWith('/session/book/')) {
    let sid = parseInt(endpoint.split('/').pop());
    let sess = store.sessions.find(s => s.id === sid);
    if (!sess || sess.status === 'BOOKED') throw new Error('Cannot book this session');
    sess.status = 'BOOKED';
    store.bookings.push({ 
      id: Date.now(), 
      sessionId: sid, 
      studentId: currentUser.id, 
      studentName: `${currentUser.firstName} ${currentUser.lastName}`, 
      counselorId: sess.counselorId, 
      startTime: sess.startTime, 
      roomNumber: sess.roomNumber, 
      status: 'BOOKED' 
    });
    let student = store.users[currentUser.username];
    student.totalSessions = store.bookings.filter(b => b.studentId === currentUser.id).length;
    student.totalMinutes = student.totalSessions * 45;
    student.streak = Math.min(5 + student.totalSessions, 30);
    addNotification(currentUser.id, 'Session booked', `Booked with ${sess.counselorName} on ${new Date(sess.startTime).toLocaleString()}`, 'success');
    addAuditLog('Book session', currentUser.id, `Booked session ${sid}`);
    return "Booked session";
  }
  
  // Unbook Session
  if (endpoint.startsWith('/session/unbook/')) {
    let sid = parseInt(endpoint.split('/').pop());
    let sess = store.sessions.find(s => s.id === sid);
    if (!sess || sess.status !== 'BOOKED') throw new Error('Cannot unbook this session');
    sess.status = 'AVAILABLE';
    store.bookings = store.bookings.filter(b => b.sessionId !== sid);
    let student = store.users[currentUser.username];
    student.totalSessions = store.bookings.filter(b => b.studentId === currentUser.id).length;
    student.totalMinutes = student.totalSessions * 45;
    student.streak = Math.max(0, student.totalSessions);
    addNotification(currentUser.id, 'Session cancelled', `Cancelled session on ${new Date(sess.startTime).toLocaleString()}`, 'info');
    addAuditLog('Unbook session', currentUser.id, `Cancelled session ${sid}`);
    return "Unbooked session";
  }
  
  // Logout
  if (endpoint === '/student/logout' || endpoint === '/counselor/logout') {
    addAuditLog('Logout', currentUser?.id, 'User logged out');
    return "Logged out successfully";
  }
  
  throw new Error('API endpoint not found');
}

// WebSocket mocks
async function mockWebSocketChat(inputMessage, currentUser) {
  let recipientUser = Object.values(store.users).find(u => u.username === inputMessage.recipientUsername);
  if (!recipientUser) throw new Error('Recipient not found');
  
  let outputMessage = {
    senderUsername: currentUser.username,
    text: inputMessage.text,
    date: new Date().toISOString()
  };
  
  let key = getChatKey(currentUser.id, recipientUser.id);
  if (!store.chatMessages[key]) store.chatMessages[key] = [];
  store.chatMessages[key].push({
    id: Date.now(),
    senderId: currentUser.id,
    text: inputMessage.text,
    timestamp: new Date().toISOString()
  });
  
  let queueKey = `user_${recipientUser.id}`;
  if (!store.messageQueue[queueKey]) store.messageQueue[queueKey] = [];
  store.messageQueue[queueKey].push({ type: 'chat', message: outputMessage });
  addNotification(recipientUser.id, 'New message', `From ${currentUser.firstName}: ${inputMessage.text.substring(0,30)}`, 'info');
  return outputMessage;
}

async function mockWebSocketGpt(inputGptMessage, currentUser) {
  let text = inputGptMessage.input;
  const crisisKeywords = ['suicide', 'kill myself', 'want to die', 'end my life', 'hurt myself', 'self harm', 'crisis', 'emergency'];
  let isCrisis = crisisKeywords.some(k => text.toLowerCase().includes(k));
  
  if (isCrisis) {
    showCrisisNotification("Crisis detected: User expressed suicidal/harmful thoughts. Please check on them.");
    addAuditLog('Crisis escalation', currentUser.id, `Message: "${text.substring(0,50)}"`);
    addNotification(currentUser.id, '⚠️ Crisis detected', 'Emergency resources shown. Counselor notified.', 'crisis');
    let crisisReply = "⚠️ **Crisis Support** ⚠️\n\n📞 Kazakhstan Crisis Helpline: 109\n📞 Emergency: 103\n🏥 National Mental Health Center: +7 (7172) 70-50-70\n\nA counselor has been notified.";
    let output = { text: crisisReply };
    let queueKey = `user_${currentUser.id}`;
    if (!store.messageQueue[queueKey]) store.messageQueue[queueKey] = [];
    store.messageQueue[queueKey].push({ type: 'gpt', message: output });
    if (!store.chatMessages['ai_student']) store.chatMessages['ai_student'] = [];
    store.chatMessages['ai_student'].push({ 
      id: Date.now(), 
      senderId: 'ai', 
      text: crisisReply, 
      timestamp: new Date().toISOString() 
    });
    return output;
  }
  
  let replies = [
    "I hear you. Let's explore coping strategies together. 🌿",
    "Thank you for sharing. How long have you felt this way?",
    "Would you like to try a quick breathing exercise? 🧘",
    "You are not alone. Let's work through this.",
    "That sounds challenging. What has helped you in the past?"
  ];
  let replyText = replies[Math.floor(Math.random() * replies.length)];
  let output = { text: replyText };
  let queueKey = `user_${currentUser.id}`;
  if (!store.messageQueue[queueKey]) store.messageQueue[queueKey] = [];
  store.messageQueue[queueKey].push({ type: 'gpt', message: output });
  if (!store.chatMessages['ai_student']) store.chatMessages['ai_student'] = [];
  store.chatMessages['ai_student'].push({ 
    id: Date.now(), 
    senderId: 'ai', 
    text: replyText, 
    timestamp: new Date().toISOString() 
  });
  return output;
}

// -------------------- REACT COMPONENT --------------------
const App = () => {
  const [currentUser, setCurrentUser] = useState(null);
  const [userRole, setUserRole] = useState(null);
  const [currentTab, setCurrentTab] = useState('chat');
  const [activeChat, setActiveChat] = useState(null);
  const [counselorConsent, setCounselorConsent] = useState(false);
  const [isDarkTheme, setIsDarkTheme] = useState(() => localStorage.getItem('mindbridge_theme') === 'dark');
  const [showNotifPanel, setShowNotifPanel] = useState(false);
  const [forceUpdate, setForceUpdate] = useState(0);
  const [showAuthForm, setShowAuthForm] = useState(null);
  const [authMode, setAuthMode] = useState('login');
  const [notifBadge, setNotifBadge] = useState(0);
  const idleTimerRef = useRef(null);
  const chatMessagesEndRef = useRef(null);

  // Helper to re-render
  const refresh = useCallback(() => {
    setForceUpdate(prev => prev + 1);
  }, []);

  // Update notification badge
  useEffect(() => {
    if (currentUser) {
      const unread = store.notifications.filter(n => n.userId === currentUser.id && !n.read).length;
      setNotifBadge(unread);
    } else {
      setNotifBadge(0);
    }
  }, [currentUser, forceUpdate]);

  // Mark notifications as read when panel opens
  const handleNotifPanelToggle = () => {
    const newShowState = !showNotifPanel;
    setShowNotifPanel(newShowState);
    if (newShowState && currentUser) {
      store.notifications.forEach(n => {
        if (n.userId === currentUser.id) n.read = true;
      });
      setNotifBadge(0);
    }
  };

  // Inactivity timer
  const resetIdleTimer = useCallback(() => {
    if (!currentUser) return;
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(() => {
      if (currentUser) {
        addNotification(currentUser.id, 'Session timeout', 'Logged out due to inactivity', 'warning');
        addAuditLog('Auto-logout', currentUser.id, 'Inactivity timeout');
        logout(true);
        showToast('Logged out due to inactivity');
      }
    }, 10 * 60 * 1000);
  }, [currentUser]);

  useEffect(() => {
    const events = ['mousemove', 'keydown', 'click', 'scroll'];
    events.forEach(ev => window.addEventListener(ev, resetIdleTimer));
    return () => {
      events.forEach(ev => window.removeEventListener(ev, resetIdleTimer));
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, [resetIdleTimer]);

  // Theme effect
  useEffect(() => {
    if (isDarkTheme) {
      document.body.classList.add('dark');
    } else {
      document.body.classList.remove('dark');
    }
    localStorage.setItem('mindbridge_theme', isDarkTheme ? 'dark' : 'light');
  }, [isDarkTheme]);

  // Scroll to bottom of chat
  useEffect(() => {
    if (chatMessagesEndRef.current) {
      chatMessagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [forceUpdate, activeChat]);

  // Login/Register handlers
  const handleLogin = async (role, username, password) => {
    try {
      const res = await mockApi(`/${role}/authenticate`, 'POST', { username, password }, currentUser);
      if (res.token) {
        const userData = store.users[username];
        setCurrentUser({ 
          id: userData.id, 
          username, 
          role, 
          firstName: userData.firstName, 
          lastName: userData.lastName, 
          totalSessions: userData.totalSessions, 
          totalMinutes: userData.totalMinutes, 
          streak: userData.streak 
        });
        setUserRole(role);
        if (role === 'student') setCounselorConsent(userData.shareConsent || false);
        setCurrentTab('chat');
        setActiveChat(null);
        setShowAuthForm(null);
        setAuthMode('login');
        showToast(`Welcome, ${userData.firstName}!`);
      }
    } catch (e) {
      showToast(e.message || 'Login failed');
    }
  };

  const handleRegister = async (role, firstName, lastName, username, password) => {
    if (!firstName || !lastName || !username || !password) { 
      showToast('Please fill all fields'); 
      return; 
    }
    try {
      await mockApi(`/${role}/register`, 'POST', { username, password, firstName, lastName }, currentUser);
      showToast('Registered successfully! Please login.');
      setAuthMode('login');
    } catch (e) {
      showToast(e.message || 'Registration failed');
    }
  };

  const logout = async (auto = false) => {
    if (!auto && !window.confirm('Are you sure you want to sign out?')) return;
    if (userRole) {
      await mockApi(`/${userRole}/logout`, 'POST', {}, currentUser);
    }
    setCurrentUser(null);
    setUserRole(null);
    setActiveChat(null);
    setCurrentTab('chat');
    setShowAuthForm(null);
    setAuthMode('login');
    setShowNotifPanel(false);
    showToast('Signed out successfully');
  };

  // Book/unbook/create session
  const bookSession = async (id) => {
    try { 
      await mockApi(`/session/book/${id}`, 'POST', {}, currentUser); 
      showToast('Session booked successfully'); 
      refresh(); 
    } catch (e) { 
      showToast(e.message); 
    }
  };
  
  const unbookSession = async (id) => {
    if (window.confirm('Are you sure you want to cancel this session?')) { 
      await mockApi(`/session/unbook/${id}`, 'POST', {}, currentUser); 
      showToast('Session cancelled'); 
      refresh(); 
    }
  };
  
  const createSession = async (st, room) => {
    if (!st || !room) return;
    try { 
      await mockApi('/session/create', 'POST', { 
        startTime: st, 
        roomNumber: room, 
        endTime: new Date(new Date(st).getTime() + 45 * 60000).toISOString() 
      }, currentUser); 
      showToast('Session created successfully'); 
      refresh(); 
    } catch (e) { 
      showToast('Error creating session'); 
    }
  };

  const updateProfile = async () => {
    const firstNameInput = document.getElementById('editFirstName');
    const lastNameInput = document.getElementById('editLastName');
    if (!firstNameInput || !lastNameInput) return;
    
    const newFirstName = firstNameInput.value;
    const newLastName = lastNameInput.value;
    if (!newFirstName || !newLastName) { 
      showToast('Name cannot be empty'); 
      return; 
    }
    try {
      await mockApi('/student/update', 'POST', { firstName: newFirstName, lastName: newLastName }, currentUser);
      setCurrentUser(prev => ({ ...prev, firstName: newFirstName, lastName: newLastName }));
      if (store.users[currentUser.username]) {
        store.users[currentUser.username].firstName = newFirstName;
        store.users[currentUser.username].lastName = newLastName;
      }
      showToast('Profile updated successfully!');
      refresh();
    } catch (e) { 
      showToast('Update failed'); 
    }
  };

  // Chat send functions
  const sendChatMessage = async (text) => {
    if (!text || !activeChat) return;
    if (activeChat.id === 'ai') {
      // Add user message to AI chat
      if (!store.chatMessages['ai_student']) store.chatMessages['ai_student'] = [];
      store.chatMessages['ai_student'].push({ 
        id: Date.now(), 
        senderId: 'user', 
        text: text, 
        timestamp: new Date().toISOString() 
      });
      await mockWebSocketGpt({ input: text }, currentUser);
      refresh();
    } else {
      let recipient = store.counselors.find(c => c.id == activeChat.id);
      if (recipient) {
        await mockWebSocketChat({ recipientUsername: recipient.username, text, fromCounselor: false }, currentUser);
        refresh();
      }
    }
  };
  
  const sendCounselorMsg = async (text) => {
    if (!text || !activeChat) return;
    let studentUser = Object.values(store.users).find(u => u.id === activeChat.id && u.role === 'student');
    if (studentUser) {
      await mockWebSocketChat({ recipientUsername: studentUser.username, text, fromCounselor: true }, currentUser);
      refresh();
    }
  };

  // Render helpers (JSX)
  const renderOnboarding = () => (
    <div style={{ maxWidth: '900px', margin: '40px auto', textAlign: 'center' }}>
      <div style={{ fontSize: '72px', marginBottom: '16px' }}>🧠</div>
      <h1 style={{ fontSize: '42px', fontWeight: 800, background: 'linear-gradient(135deg, var(--primary), var(--primary-dark))', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>MindBridge</h1>
      <p className="text-muted" style={{ fontSize: '18px', marginTop: '8px' }}>Student mental health support · Kazakhstan</p>
      <div className="role-grid">
        <div className="role-card" onClick={() => { setShowAuthForm('student'); setAuthMode('login'); }}>
          <div className="role-icon">📘</div>
          <div className="role-title">I'm a Student</div>
          <p className="role-desc">Book sessions, chat with counselors & AI</p>
        </div>
        <div className="role-card" onClick={() => { setShowAuthForm('counselor'); setAuthMode('login'); }}>
          <div className="role-icon">📋</div>
          <div className="role-title">I'm a Counselor</div>
          <p className="role-desc">Manage sessions & support your students</p>
        </div>
      </div>
      <p className="text-muted">Demo accounts: <strong>student/pass</strong> or <strong>counselor/pass</strong></p>
    </div>
  );

  const renderAuthForm = () => {
    if (!showAuthForm) return null;
    const role = showAuthForm;
    
    if (authMode === 'login') {
      return (
        <div className="card" style={{ maxWidth: '500px', margin: '40px auto' }}>
          <div style={{ textAlign: 'center', marginBottom: '24px' }}>
            <div style={{ fontSize: '48px' }}>{role === 'student' ? '📘' : '📋'}</div>
            <h2>{role === 'student' ? 'Student Sign In' : 'Counselor Sign In'}</h2>
          </div>
          <div className="form-group">
            <input id="loginUsername" className="form-input" placeholder="Username" defaultValue={role} />
          </div>
          <div className="form-group">
            <input id="loginPassword" type="password" className="form-input" placeholder="Password" defaultValue="pass" />
          </div>
          <button 
            className="btn btn-primary btn-block" 
            onClick={() => handleLogin(
              role, 
              document.getElementById('loginUsername').value, 
              document.getElementById('loginPassword').value
            )}
          >
            Sign In →
          </button>
          <p className="text-muted" style={{ textAlign: 'center', marginTop: '16px' }}>
            <a href="#" onClick={(e) => { e.preventDefault(); setAuthMode('register'); }}>Create new account</a>
          </p>
          <button 
            className="btn btn-secondary btn-block" 
            style={{ marginTop: '16px' }} 
            onClick={() => { setShowAuthForm(null); setAuthMode('login'); }}
          >
            ← Back
          </button>
        </div>
      );
    } else {
      return (
        <div className="card" style={{ maxWidth: '500px', margin: '40px auto' }}>
          <div style={{ textAlign: 'center', marginBottom: '24px' }}>
            <div style={{ fontSize: '48px' }}>✨</div>
            <h2>Create {role === 'student' ? 'Student' : 'Counselor'} Account</h2>
          </div>
          <div className="form-group">
            <input id="regFirstName" className="form-input" placeholder="First Name" />
          </div>
          <div className="form-group">
            <input id="regLastName" className="form-input" placeholder="Last Name" />
          </div>
          <div className="form-group">
            <input id="regUsername" className="form-input" placeholder="Username" />
          </div>
          <div className="form-group">
            <input id="regPassword" type="password" className="form-input" placeholder="Password" />
          </div>
          <button 
            className="btn btn-primary btn-block" 
            onClick={() => handleRegister(
              role,
              document.getElementById('regFirstName').value,
              document.getElementById('regLastName').value,
              document.getElementById('regUsername').value,
              document.getElementById('regPassword').value
            )}
          >
            Register →
          </button>
          <p className="text-muted" style={{ textAlign: 'center', marginTop: '16px' }}>
            <a href="#" onClick={(e) => { e.preventDefault(); setAuthMode('login'); }}>Back to Sign In</a>
          </p>
        </div>
      );
    }
  };

  // Student chat list/detail
  const renderStudentChatList = () => {
    let partners = [{ id: 'ai', name: 'AI Psychologist', type: 'ai', preview: store.chatMessages['ai_student']?.slice(-1)[0]?.text || "Ask me anything" }];
    store.counselors.forEach(c => {
      let key = getChatKey(currentUser.id, c.id);
      let msgs = store.chatMessages[key] || [];
      let preview = msgs.length ? msgs[msgs.length-1].text.substring(0, 60) : "Start conversation";
      partners.push({ id: c.id, name: `${c.firstName} ${c.lastName}`, type: 'counselor', preview: preview });
    });
    return (
      <div>
        <h2>💬 Your Conversations</h2>
        <div className="chat-list">
          {partners.map(p => (
            <div key={p.id} className="chat-item" onClick={() => setActiveChat({ id: p.id, name: p.name, type: p.type })}>
              <div>
                <div className="chat-name">{p.name}</div>
                <div className="chat-preview">{p.preview}</div>
              </div>
              <span>→</span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderStudentChatDetail = () => {
    let messages = [];
    if (activeChat.id === 'ai') {
      messages = store.chatMessages['ai_student'] || [];
    } else {
      let key = getChatKey(currentUser.id, activeChat.id);
      messages = (store.chatMessages[key] || []).map(m => ({
        text: m.text,
        date: m.timestamp,
        sender: m.senderId === currentUser.id
      }));
    }
    
    return (
      <div className="chat-detail">
        <div className="chat-detail-header">
          <button className="back-btn" onClick={() => setActiveChat(null)}>←</button>
          <h3>{activeChat.name}</h3>
        </div>
        <div className="chat-messages">
          {messages.map((m, idx) => (
            <div key={m.id || idx} className={`message ${m.sender ? 'user' : 'other'}`}>
              {m.text}
              <div className="text-muted" style={{ fontSize: '10px', marginTop: '4px' }}>
                {m.date ? new Date(m.date).toLocaleTimeString() : ''}
              </div>
            </div>
          ))}
          <div ref={chatMessagesEndRef} />
        </div>
        <div className="chat-input-area">
          <input 
            type="text" 
            id="chatInput" 
            className="form-input" 
            placeholder="Type a message..." 
            autoFocus 
            onKeyPress={(e) => {
              if (e.key === 'Enter') {
                const input = document.getElementById('chatInput');
                if (input && input.value.trim()) {
                  sendChatMessage(input.value);
                  input.value = '';
                }
              }
            }}
          />
          <button 
            className="btn btn-primary" 
            onClick={() => {
              const input = document.getElementById('chatInput');
              if (input && input.value.trim()) {
                sendChatMessage(input.value);
                input.value = '';
              }
            }}
          >
            Send
          </button>
        </div>
      </div>
    );
  };

  const renderCounselorChatList = () => {
    let students = [];
    for (let u of Object.values(store.users)) {
      if (u.role === 'student') {
        let key = getChatKey(currentUser.id, u.id);
        let msgs = store.chatMessages[key] || [];
        let preview = msgs.length ? msgs[msgs.length-1].text.substring(0, 60) : "Start conversation";
        students.push({ id: u.id, name: `${u.firstName} ${u.lastName}`, preview: preview });
      }
    }
    if (students.length === 0) students.push({ id: 1, name: "Aruzhan Orazova", preview: "Say hello" });
    return (
      <div>
        <h2>📋 Student Conversations</h2>
        <div className="chat-list">
          {students.map(s => (
            <div key={s.id} className="chat-item" onClick={() => setActiveChat({ id: s.id, name: s.name, type: 'student' })}>
              <div>
                <div className="chat-name">{s.name}</div>
                <div className="chat-preview">{s.preview}</div>
              </div>
              <span>→</span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderCounselorChatDetail = () => {
    let key = getChatKey(currentUser.id, activeChat.id);
    let messages = (store.chatMessages[key] || []).map(m => ({
      id: m.id,
      text: m.text,
      date: m.timestamp,
      sender: m.senderId === currentUser.id
    }));
    
    return (
      <div className="chat-detail">
        <div className="chat-detail-header">
          <button className="back-btn" onClick={() => setActiveChat(null)}>←</button>
          <h3>{activeChat.name}</h3>
        </div>
        <div className="chat-messages">
          {messages.map((m, idx) => (
            <div key={m.id || idx} className={`message ${m.sender ? 'user' : 'other'}`}>
              {m.text}
              <div className="text-muted" style={{ fontSize: '10px', marginTop: '4px' }}>
                {m.date ? new Date(m.date).toLocaleTimeString() : ''}
              </div>
            </div>
          ))}
          <div ref={chatMessagesEndRef} />
        </div>
        <div className="chat-input-area">
          <input 
            type="text" 
            id="chatInputCounselor" 
            className="form-input" 
            placeholder="Reply to student..." 
            autoFocus 
            onKeyPress={(e) => {
              if (e.key === 'Enter') {
                const input = document.getElementById('chatInputCounselor');
                if (input && input.value.trim()) {
                  sendCounselorMsg(input.value);
                  input.value = '';
                }
              }
            }}
          />
          <button 
            className="btn btn-primary" 
            onClick={() => {
              const input = document.getElementById('chatInputCounselor');
              if (input && input.value.trim()) {
                sendCounselorMsg(input.value);
                input.value = '';
              }
            }}
          >
            Send
          </button>
        </div>
      </div>
    );
  };

  const renderStudentSchedule = () => {
    let available = store.sessions.filter(s => s.status === 'AVAILABLE');
    let myBookings = store.bookings.filter(b => b.studentId === currentUser.id);
    return (
      <div>
        <h2>📅 Book a Session</h2>
        <div className="sessions-grid">
          {store.counselors.map(c => {
            let slots = available.filter(s => s.counselorId === c.id);
            return (
              <div key={c.id} className="counselor-session-card">
                <div className="card-header">
                  <h3>{c.firstName} {c.lastName}</h3>
                  <p>{c.specialty} · {c.availability}</p>
                </div>
                <div className="slots-container">
                  {slots.length ? slots.map(s => (
                    <div key={s.id} className="slot-item-modern">
                      <div>
                        <div className="slot-date">📅 {new Date(s.startTime).toLocaleString()}</div>
                        <div className="slot-room">📍 {s.roomNumber}</div>
                      </div>
                      <button className="btn btn-primary btn-sm" onClick={() => bookSession(s.id)}>Book</button>
                    </div>
                  )) : <div className="full-message-modern">🔴 Full — no available slots</div>}
                </div>
              </div>
            );
          })}
        </div>
        <div className="card mt-3">
          <h3>📌 My Upcoming Sessions</h3>
          {myBookings.map(b => (
            <div key={b.id} className="booking-item">
              <div>📅 {new Date(b.startTime).toLocaleString()} · 📍 {b.roomNumber}</div>
              <button className="btn btn-danger btn-sm" onClick={() => unbookSession(b.sessionId)}>Cancel</button>
            </div>
          ))}
          {myBookings.length === 0 && <p className="text-muted">No bookings yet</p>}
        </div>
      </div>
    );
  };

  const renderCounselorSchedule = () => {
    let mySessions = store.sessions.filter(s => s.counselorId === currentUser.id);
    return (
      <div>
        <div className="card">
          <button 
            className="btn btn-primary" 
            onClick={() => { 
              let d = prompt('Enter date and time (ISO format, e.g., 2026-05-01T14:00:00)'); 
              let r = prompt('Enter room number'); 
              if (d && r) createSession(d, r); 
            }}
          >
            + Create New Session
          </button>
        </div>
        <div className="sessions-grid">
          {mySessions.map(s => (
            <div key={s.id} className="counselor-session-card">
              <div className="card-header">
                <h3>{new Date(s.startTime).toLocaleString()}</h3>
                <p>📍 {s.roomNumber}</p>
              </div>
              <div className="slots-container">
                <div className="flex-between">
                  <span className={`status-badge ${s.status === 'AVAILABLE' ? 'status-available' : 'status-booked'}`}>
                    {s.status === 'AVAILABLE' ? '✓ Available' : '📅 Booked'}
                  </span>
                  {s.status === 'BOOKED' && <span className="text-muted">👤 Student assigned</span>}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderStudentResources = () => {
    const kzResources = [
      { title: "National Mental Health Center", phone: "+7 (7172) 70-50-70", desc: "Nur‑Sultan", link: "https://ncpz.kz" },
      { title: "NeMolchi.kz – Don't Stay Silent", phone: "109", desc: "24/7 helpline" },
      { title: "Kazakhstan Crisis Helpline", phone: "8-800-080-10-10", desc: "National crisis line" },
      { title: "Almaty City Psychological Service", phone: "+7 (727) 273-74-74", desc: "In‑person counseling" }
    ];
    return (
      <div>
        <h2>📚 Kazakhstan Resources</h2>
        <div className="resource-list">
          {kzResources.map((r, idx) => (
            <div key={idx} className="resource-item">
              <strong>{r.title}</strong>
              <p>{r.desc}</p>
              <p>📞 {r.phone}</p>
              {r.link && <a href={r.link} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm">Website →</a>}
            </div>
          ))}
        </div>
        <div className="crisis-alert">
          <strong>🚨 Crisis: Call 109 or 103</strong>
        </div>
      </div>
    );
  };

  const renderCounselorResources = () => {
    const counselorResources = [
      { title: "Crisis Intervention Protocol", description: "Step-by-step guide for handling student crises", icon: "🆘" },
      { title: "Ethical Guidelines for AI-Assisted Counseling", description: "Best practices for using AI in mental health", icon: "⚖️" },
      { title: "Trauma-Informed Care Training", description: "Online course (Free for MindBridge counselors)", icon: "📚" },
      { title: "Student Confidentiality & Consent", description: "Legal framework in Kazakhstan", icon: "🔒" },
      { title: "Self-Care for Counselors", description: "Prevent burnout and maintain wellbeing", icon: "🌿" },
      { title: "Motivational Interviewing Techniques", description: "Evidence-based communication strategies", icon: "💬" }
    ];
    return (
      <div>
        <h2>📚 Professional Resources for Counselors</h2>
        <div className="resource-list">
          {counselorResources.map((r, idx) => (
            <div key={idx} className="resource-item">
              <div style={{ fontSize: '32px', marginBottom: '8px' }}>{r.icon}</div>
              <strong>{r.title}</strong>
              <p className="text-muted mt-1">{r.description}</p>
              <button 
                className="btn btn-outline btn-sm mt-2" 
                onClick={() => alert(`Resource: ${r.title}\n\n${r.description}\n\nMore details would be available in the full version.`)}
              >
                View Resource →
              </button>
            </div>
          ))}
        </div>
        <div className="card mt-3">
          <h3>📅 Upcoming Webinars & Trainings</h3>
          <div className="booking-item">
            <div>🗓️ Apr 25, 2026 · Ethics in Digital Mental Health</div>
            <button className="btn btn-primary btn-sm" onClick={() => alert('Registration link would be sent to your email.')}>Register</button>
          </div>
          <div className="booking-item">
            <div>🗓️ May 2, 2026 · Suicide Prevention & Risk Assessment</div>
            <button className="btn btn-primary btn-sm" onClick={() => alert('Registration link would be sent to your email.')}>Register</button>
          </div>
        </div>
      </div>
    );
  };

  const renderCounselorAnalytics = () => {
    let crisisCount = store.auditLogs.filter(l => l.action.includes('Crisis')).length;
    let totalChatMsgs = Object.values(store.chatMessages).flat().length;
    let counselorSessions = store.sessions.filter(s => s.counselorId === currentUser.id).length;
    let activeStudents = store.bookings.filter(b => b.counselorId === currentUser.id).length;
    return (
      <div>
        <h2>📊 Analytics Dashboard</h2>
        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-number">{totalChatMsgs}</div>
            <div>Chat Messages</div>
          </div>
          <div className="stat-card">
            <div className="stat-number">{crisisCount}</div>
            <div>Crisis Escalations</div>
          </div>
          <div className="stat-card">
            <div className="stat-number">{counselorSessions}</div>
            <div>Your Sessions</div>
          </div>
          <div className="stat-card">
            <div className="stat-number">{activeStudents}</div>
            <div>Active Students</div>
          </div>
        </div>
        <div className="card">
          <h3>📈 Counselor Workload</h3>
          <p>Sessions this week: {store.sessions.filter(s => s.counselorId === currentUser.id && new Date(s.startTime) > new Date(Date.now()-7*86400000)).length}</p>
          <p>Upcoming sessions: {store.sessions.filter(s => s.counselorId === currentUser.id && s.status === 'BOOKED' && new Date(s.startTime) > new Date()).length}</p>
        </div>
        <div className="card">
          <h3>📋 Audit Logs (last 10 actions)</h3>
          {store.auditLogs.slice(0,10).map(l => (
            <div key={l.id} className="text-muted" style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
              [{new Date(l.timestamp).toLocaleString()}] {l.action} - {l.details}
            </div>
          ))}
        </div>
        <div className="card">
          <h3>🔔 Notification Logs</h3>
          {store.notifications.slice(0,10).map(n => (
            <div key={n.id} className="text-muted">{new Date(n.timestamp).toLocaleString()}: {n.title} - {n.message}</div>
          ))}
        </div>
      </div>
    );
  };

  const renderStudentProfile = () => {
    let user = store.users[currentUser.username];
    let totalSessions = user?.totalSessions || 0;
    let totalMinutes = user?.totalMinutes || 0;
    let streak = user?.streak || 0;
    return (
      <div>
        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-number">{totalSessions}</div>
            <div className="stat-label">Sessions</div>
          </div>
          <div className="stat-card">
            <div className="stat-number">{totalMinutes}</div>
            <div className="stat-label">Minutes</div>
          </div>
          <div className="stat-card">
            <div className="stat-number">{streak}</div>
            <div className="stat-label">Day Streak</div>
          </div>
        </div>
        <div className="card">
          <h3>👤 Profile Information</h3>
          <div className="form-group">
            <label className="form-label">First Name</label>
            <input id="editFirstName" className="form-input" defaultValue={currentUser.firstName} />
          </div>
          <div className="form-group">
            <label className="form-label">Last Name</label>
            <input id="editLastName" className="form-input" defaultValue={currentUser.lastName} />
          </div>
          <div className="form-group">
            <label className="form-label">Username</label>
            <input className="form-input" value={currentUser.username} disabled />
          </div>
          <button className="btn btn-primary" onClick={updateProfile}>Save Changes</button>
        </div>
        <div className="card">
          <div className="flex-between">
            <span>🌓 Dark / Light Theme</span>
            <div className={`toggle-switch ${isDarkTheme ? 'active' : ''}`} onClick={() => setIsDarkTheme(!isDarkTheme)}></div>
          </div>
          <div className="flex-between mt-3">
            <span>🔐 Share chat history with counselor</span>
            <div 
              className={`toggle-switch ${counselorConsent ? 'active' : ''}`} 
              onClick={() => { 
                const newConsent = !counselorConsent; 
                setCounselorConsent(newConsent); 
                if (store.users[currentUser.username]) {
                  store.users[currentUser.username].shareConsent = newConsent;
                }
                showToast(newConsent ? 'Chat sharing enabled' : 'Chat sharing disabled'); 
                refresh(); 
              }}
            ></div>
          </div>
          <p className="text-muted mt-2">
            {counselorConsent ? '✅ Consent granted. Counselors may review conversations.' : '❌ Consent not given. Your chats remain private.'}
          </p>
          <button className="btn btn-secondary mt-3" onClick={() => logout()}>Sign Out</button>
        </div>
      </div>
    );
  };

  const renderCounselorProfile = () => (
    <div className="card">
      <div className="flex-between">
        <span>🌓 Dark / Light Theme</span>
        <div className={`toggle-switch ${isDarkTheme ? 'active' : ''}`} onClick={() => setIsDarkTheme(!isDarkTheme)}></div>
      </div>
      <button className="btn btn-secondary mt-3" onClick={() => logout()}>Sign Out</button>
    </div>
  );

  // Main render
  if (!currentUser) {
    return (
      <div className="app-container">
        <div className="app-header">
          <div className="logo">
            <h1>🧠 MindBridge</h1>
            <p>Mental wellness for students · Kazakhstan</p>
          </div>
          <div className="header-right">
            <div className="notification-bell">
              <span>🔔</span>
              <span className="notification-badge">0</span>
            </div>
          </div>
        </div>
        <div className="main-content">
          {showAuthForm ? renderAuthForm() : renderOnboarding()}
        </div>
      </div>
    );
  }

  // Logged in view
  const getNavTabs = () => {
    const tabs = userRole === 'student' 
      ? ['chat', 'schedule', 'resources', 'profile'] 
      : ['chat', 'schedule', 'resources', 'analytics', 'profile'];
    return tabs.map(tab => (
      <button 
        key={tab} 
        className={`nav-btn ${currentTab === tab ? 'active' : ''}`} 
        onClick={() => { setCurrentTab(tab); setActiveChat(null); }}
      >
        {tab === 'chat' ? '💬 Chat' : tab === 'schedule' ? '📅 Schedule' : tab === 'resources' ? '📚 Resources' : tab === 'analytics' ? '📊 Analytics' : '👤 Profile'}
      </button>
    ));
  };

  const renderContent = () => {
    if (userRole === 'student') {
      if (currentTab === 'chat') return activeChat ? renderStudentChatDetail() : renderStudentChatList();
      if (currentTab === 'schedule') return renderStudentSchedule();
      if (currentTab === 'resources') return renderStudentResources();
      return renderStudentProfile();
    } else {
      if (currentTab === 'chat') return activeChat ? renderCounselorChatDetail() : renderCounselorChatList();
      if (currentTab === 'schedule') return renderCounselorSchedule();
      if (currentTab === 'resources') return renderCounselorResources();
      if (currentTab === 'analytics') return renderCounselorAnalytics();
      return renderCounselorProfile();
    }
  };

  const userNotifications = currentUser ? store.notifications.filter(n => n.userId === currentUser.id).slice(0, 15) : [];

  return (
    <div className="app-container">
      <div className="app-header">
        <div className="logo">
          <h1>🧠 MindBridge</h1>
          <p>Mental wellness for students · Kazakhstan</p>
        </div>
        <div className="header-right">
          <div className="notification-bell" onClick={handleNotifPanelToggle}>
            🔔 
            {notifBadge > 0 && <span className="notification-badge">{notifBadge}</span>}
            <div className={`notification-panel ${showNotifPanel ? 'show' : ''}`}>
              {userNotifications.length > 0 ? (
                userNotifications.map(n => (
                  <div key={n.id} className="notification-item">
                    <strong>{n.title}</strong><br />
                    {n.message}<br />
                    <small>{new Date(n.timestamp).toLocaleString()}</small>
                  </div>
                ))
              ) : (
                <div className="notification-item">No notifications</div>
              )}
            </div>
          </div>
          <div className="user-info">
            <span>{currentUser.firstName}</span>
            <button className="btn-secondary" onClick={() => logout()}>Sign out</button>
          </div>
        </div>
      </div>
      <div className="nav-tabs">{getNavTabs()}</div>
      <div className="main-content">{renderContent()}</div>
    </div>
  );
};

export default App;