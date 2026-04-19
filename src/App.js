import React, { useState, useEffect } from 'react';
import { 
  ShoppingBag, 
  Settings, 
  Plus, 
  Edit2, 
  Trash2, 
  LogOut, 
  ExternalLink, 
  Link as LinkIcon,
  Tag,
  Lock,
  ChevronLeft,
  Camera,
  Upload,
  Loader2,
  Search
} from 'lucide-react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, collection, doc, setDoc, onSnapshot, deleteDoc } from 'firebase/firestore';

// --- FIREBASE CONFIGURATION ---
// PENTING: Jika Anda meng-hosting aplikasi ini di Vercel, 
// ganti isi objek ini dengan Config dari akun Firebase Anda sendiri!
const fallbackConfig = {
  apiKey: "AIzaSyBy-NqpuZ8UfdIPyJXWOwADkKeYsM7u6dc",
  authDomain: "link-affiliate-6be7b.firebaseapp.com",
  projectId: "link-affiliate-6be7b",
  storageBucket: "link-affiliate-6be7b.firebasestorage.app",
  messagingSenderId: "545072917201",
  appId: "1:545072917201:web:477f0144334a08045fb3f0"
};

const firebaseConfig = typeof __firebase_config !== 'undefined' 
  ? JSON.parse(__firebase_config) 
  : fallbackConfig;

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';

const defaultProfile = {
  name: 'Racun Shopee Nisa',
  bio: 'Temukan barang-barang unik & murah di sini! 👇',
  avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80'
};

// SECRET ADMIN PIN
const ADMIN_PIN = '2026';

export default function App() {
  // State Management
  const [view, setView] = useState('public'); 
  const [profile, setProfile] = useState(defaultProfile);
  const [products, setProducts] = useState([]);
  const [searchQuery, setSearchQuery] = useState(''); 
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [isLoading, setIsLoading] = useState(true);
  const [user, setUser] = useState(null);
  
  // Form State
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [showProductModal, setShowProductModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [formData, setFormData] = useState({ title: '', price: '', image: '', link: '', category: 'Umum' });
  
  // Auth/Error State
  const [pin, setPin] = useState('');
  const [loginError, setLoginError] = useState('');
  const [actionError, setActionError] = useState('');
  const [isCompressing, setIsCompressing] = useState(false);

  // 1. Inisialisasi Auth
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (error) {
        console.error("Auth error:", error);
        setIsLoading(false);
      }
    };
    initAuth();

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });
    return () => unsubscribe();
  }, []);

  // 2. Fetch Data dari Firestore
  useEffect(() => {
    if (!user) return;

    const profileRef = doc(db, 'artifacts', appId, 'public', 'data', 'profile', 'default');
    const productsCollectionRef = collection(db, 'artifacts', appId, 'public', 'data', 'products');

    setIsLoading(true);

    const unsubProfile = onSnapshot(profileRef, (docSnap) => {
      if (docSnap.exists()) {
        setProfile(docSnap.data());
      } else {
        setDoc(profileRef, defaultProfile).catch(console.error);
      }
    }, console.error);

    const unsubProducts = onSnapshot(productsCollectionRef, (snapshot) => {
      const productsData = [];
      snapshot.forEach((doc) => {
        productsData.push({ id: doc.id, ...doc.data() });
      });
      setProducts(productsData.sort((a, b) => b.createdAt - a.createdAt));
      setIsLoading(false);
    }, (error) => {
      console.error("Error fetching products:", error);
      setIsLoading(false);
    });

    return () => {
      unsubProfile();
      unsubProducts();
    };
  }, [user]);

  // Handlers
  const handleLogin = (e) => {
    e.preventDefault();
    if (pin === ADMIN_PIN) { 
      setView('admin');
      setPin('');
      setLoginError('');
    } else {
      setLoginError('PIN tidak valid.');
      setPin('');
    }
  };

  const saveProfileToCloud = async () => {
    if (!user) return;
    try {
      const profileRef = doc(db, 'artifacts', appId, 'public', 'data', 'profile', 'default');
      await setDoc(profileRef, profile);
      setIsEditingProfile(false);
      setActionError('');
    } catch (error) {
      setActionError('Gagal menyimpan profil ke Cloud.');
    }
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    if (!user) return;

    try {
      if (editingProduct) {
        const productRef = doc(db, 'artifacts', appId, 'public', 'data', 'products', editingProduct.id);
        await setDoc(productRef, { ...formData, updatedAt: Date.now() }, { merge: true });
      } else {
        const newProductId = Date.now().toString();
        const productRef = doc(db, 'artifacts', appId, 'public', 'data', 'products', newProductId);
        await setDoc(productRef, { ...formData, createdAt: Date.now() });
      }
      setShowProductModal(false);
      setEditingProduct(null);
      setActionError('');
    } catch (error) {
      setActionError('Gagal menyimpan produk. Pastikan koneksi internet stabil.');
    }
  };

  const handleDeleteProduct = async (id) => {
    if (!user) return;
    if (window.confirm('Yakin ingin menghapus produk ini?')) {
      try {
        const productRef = doc(db, 'artifacts', appId, 'public', 'data', 'products', id);
        await deleteDoc(productRef);
      } catch (error) {
        setActionError('Gagal menghapus produk.');
      }
    }
  };

  const openAddModal = () => {
    setEditingProduct(null);
    setFormData({ title: '', price: '', image: '', link: '', category: 'Umum' });
    setShowProductModal(true);
  };

  // --- AUTO COMPRESS IMAGE FUNCTION ---
  const handleImageUpload = (e, callback) => {
    const file = e.target.files[0];
    if (!file) return;

    setIsCompressing(true);
    setActionError('');

    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target.result;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 800;
        let scaleSize = 1;
        
        if (img.width > MAX_WIDTH) {
          scaleSize = MAX_WIDTH / img.width;
        }
        
        canvas.width = img.width * scaleSize;
        canvas.height = img.height * scaleSize;
        
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        
        const compressedBase64 = canvas.toDataURL('image/jpeg', 0.7);
        
        const sizeInBytes = Math.round((compressedBase64.length * 3) / 4);
        if (sizeInBytes > 800 * 1024) {
           setActionError('Gambar masih terlalu besar setelah dikompres. Gunakan gambar lain.');
        } else {
           callback(compressedBase64);
        }
        setIsCompressing(false);
      };
      img.onerror = () => {
        setActionError('Gagal membaca gambar.');
        setIsCompressing(false);
      };
    };
  };

  const categories = ['Semua', ...new Set(products.map(p => p.category || 'Umum'))];

  const filteredProducts = products.filter(product => {
    const matchesSearch = (product.title || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = selectedCategory === 'Semua' || (product.category || 'Umum') === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  // ==========================================
  // RENDER VIEWS
  // ==========================================

  if (isLoading && view === 'public') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
         <div className="flex flex-col items-center text-orange-500">
           <Loader2 className="w-10 h-10 animate-spin mb-4" />
           <p className="font-medium animate-pulse">Memuat Etalase...</p>
         </div>
      </div>
    );
  }

  if (view === 'login') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-orange-400 via-orange-300 to-orange-500 flex items-center justify-center p-4 relative overflow-hidden">
        {/* Dekorasi Glassmorphism */}
        <div className="absolute top-10 left-10 w-48 h-48 bg-white/30 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute bottom-10 right-10 w-48 h-48 bg-red-500/20 rounded-full blur-3xl pointer-events-none"></div>

        <div className="bg-white/20 backdrop-blur-xl border border-white/40 max-w-[320px] w-full rounded-[30px] shadow-[0_8px_32px_0_rgba(0,0,0,0.15)] p-8 text-center relative z-10">
          <button onClick={() => {
              setView('public');
              setLoginError('');
              setPin('');
            }} className="absolute top-4 left-4 text-white/70 hover:text-white transition-colors bg-white/10 hover:bg-white/20 p-1.5 rounded-full backdrop-blur-sm">
            <ChevronLeft className="w-5 h-5" />
          </button>
          
          <div className="w-16 h-16 bg-white/20 text-white rounded-full flex items-center justify-center mx-auto mb-4 shadow-inner border border-white/30 backdrop-blur-md">
            <Lock className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-white mb-1 drop-shadow-sm">Akses Admin</h2>
          <p className="text-white/80 text-xs mb-8 font-medium">Halaman khusus pemilik etalase</p>
          
          <form onSubmit={handleLogin}>
            <input
              type="password"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="PIN"
              className="w-full text-center text-2xl tracking-[0.5em] px-4 py-3.5 bg-white/20 border border-white/40 text-white placeholder-white/60 rounded-2xl mb-4 focus:outline-none focus:border-white focus:bg-white/30 transition-all font-mono shadow-inner"
              autoFocus
            />
            {loginError && <p className="text-red-100 bg-red-500/50 backdrop-blur-md border border-red-500/50 py-2 rounded-xl text-xs mb-4 font-bold animate-in zoom-in">{loginError}</p>}
            <button 
              type="submit"
              className="w-full bg-white/30 hover:bg-white/40 text-white border border-white/40 font-bold py-3.5 rounded-2xl transition-all shadow-[0_4px_15px_rgba(0,0,0,0.1)] backdrop-blur-md flex items-center justify-center"
            >
              Autentikasi
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (view === 'admin') {
    return (
      <div className="min-h-screen bg-gray-50 pb-24 relative">
        <div className="bg-white border-b border-gray-200 sticky top-0 z-20 shadow-sm">
          <div className="max-w-2xl mx-auto px-4 py-4 flex justify-between items-center">
            <div className="flex items-center space-x-2">
              <Settings className="w-6 h-6 text-orange-500" />
              <h1 className="text-lg font-bold text-gray-800">Manajemen Etalase</h1>
            </div>
            <button 
              onClick={() => setView('public')}
              className="text-gray-500 hover:text-red-500 flex items-center text-sm font-medium transition-colors bg-gray-100 px-3 py-1.5 rounded-lg"
            >
              <LogOut className="w-4 h-4 mr-1" /> Selesai
            </button>
          </div>
        </div>

        <div className="max-w-2xl mx-auto px-4 mt-6">
          {actionError && (
            <div className="bg-red-50 text-red-500 p-3 rounded-xl mb-4 text-sm font-medium border border-red-100">
              {actionError}
            </div>
          )}

          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 mb-6">
            <div className="flex justify-between items-center mb-4 border-b border-gray-50 pb-4">
              <h2 className="font-bold text-gray-800">Profil Etalase</h2>
              <button 
                onClick={() => setIsEditingProfile(!isEditingProfile)}
                className={`text-sm font-medium px-3 py-1 rounded-full ${isEditingProfile ? 'bg-gray-100 text-gray-600' : 'bg-orange-50 text-orange-600'}`}
              >
                {isEditingProfile ? 'Batal' : 'Edit Profil'}
              </button>
            </div>

            {isEditingProfile ? (
              <div className="space-y-4">
                <div className="flex flex-col items-center">
                  <div className="relative w-20 h-20 rounded-full overflow-hidden border-2 border-gray-200 group bg-gray-100 flex items-center justify-center">
                    {isCompressing ? (
                       <Loader2 className="w-6 h-6 text-orange-500 animate-spin" />
                    ) : profile.avatar ? (
                       <img src={profile.avatar} alt="Profile" className="w-full h-full object-cover" />
                    ) : (
                       <Camera className="w-6 h-6 text-gray-400" />
                    )}
                    <label className="absolute inset-0 bg-black/40 flex items-center justify-center cursor-pointer opacity-0 group-hover:opacity-100 transition-opacity">
                      <Upload className="w-6 h-6 text-white" />
                      <input 
                        type="file" 
                        accept="image/*" 
                        className="hidden" 
                        onChange={(e) => handleImageUpload(e, (base64) => setProfile({...profile, avatar: base64}))} 
                      />
                    </label>
                  </div>
                  <p className="text-xs text-gray-500 mt-2 text-center">Ketuk foto untuk mengubah</p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Nama Tampilan</label>
                  <input 
                    type="text" 
                    value={profile.name}
                    onChange={(e) => setProfile({...profile, name: e.target.value})}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100 transition-all" 
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Bio / Deskripsi</label>
                  <input 
                    type="text" 
                    value={profile.bio}
                    onChange={(e) => setProfile({...profile, bio: e.target.value})}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100 transition-all" 
                  />
                </div>
                <button 
                  onClick={saveProfileToCloud}
                  className="w-full bg-black text-white rounded-xl py-3 text-sm font-bold mt-2 hover:bg-gray-800 transition-colors shadow-lg"
                >
                   Simpan Profil
                </button>
              </div>
            ) : (
              <div className="flex items-center space-x-4">
                <img src={profile.avatar} alt="Profile" className="w-16 h-16 rounded-full object-cover border border-gray-200 bg-gray-100" />
                <div>
                  <h3 className="font-bold text-gray-800 text-lg">{profile.name}</h3>
                  <p className="text-sm text-gray-500">{profile.bio}</p>
                </div>
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
              <div>
                <h2 className="font-bold text-gray-800">Daftar Link Affiliate</h2>
                <p className="text-xs text-gray-500 mt-1">{products.length} produk di Cloud</p>
              </div>
              <button 
                onClick={openAddModal}
                className="bg-orange-500 hover:bg-orange-600 text-white rounded-xl px-4 py-2.5 text-sm font-bold flex items-center transition-colors shadow-sm shadow-orange-200"
              >
                <Plus className="w-4 h-4 mr-1" /> Tambah Baru
              </button>
            </div>

            <div className="divide-y divide-gray-50">
              {products.length === 0 ? (
                <div className="p-10 text-center text-gray-400">
                  <div className="bg-gray-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-3">
                    <ShoppingBag className="w-8 h-8 text-gray-300" />
                  </div>
                  <p>Belum ada produk di etalase.</p>
                </div>
              ) : (
                  products.map((product) => (
                    <div key={product.id} className="p-4 flex items-center hover:bg-gray-50 transition-colors">
                      <div className="w-16 h-16 rounded-xl overflow-hidden bg-gray-100 border border-gray-200 flex-shrink-0 flex items-center justify-center">
                        {product.image ? (
                          <img src={product.image} alt={product.title} className="w-full h-full object-cover" />
                        ) : (
                          <ShoppingBag className="w-6 h-6 text-gray-300" />
                        )}
                      </div>
                      <div className="ml-4 flex-grow min-w-0">
                        <h3 className="text-sm font-bold text-gray-800 truncate">{product.title}</h3>
                        <div className="flex items-center mt-1.5 space-x-3">
                          <span className="text-xs font-bold text-orange-600 bg-orange-100 px-2 py-0.5 rounded-md">
                            {product.price || '-'}
                          </span>
                          <a href={product.link} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-500 hover:underline flex items-center truncate">
                            <LinkIcon className="w-3 h-3 mr-1" /> Buka Link
                          </a>
                        </div>
                      </div>
                      <div className="ml-4 flex flex-col space-y-2">
                        <button onClick={() => {
                          setEditingProduct(product);
                          setFormData({ title: product.title||'', price: product.price||'', image: product.image||'', link: product.link||'', category: product.category||'Umum' });
                          setShowProductModal(true);
                        }} className="p-2 text-blue-500 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button onClick={() => handleDeleteProduct(product.id)} className="p-2 text-red-500 bg-red-50 hover:bg-red-100 rounded-lg transition-colors">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>

        {showProductModal && (
          <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
            <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
              <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50 flex-shrink-0">
                <h2 className="font-bold text-gray-800 text-lg">
                  {editingProduct ? 'Edit Produk' : 'Tambah Produk Baru'}
                </h2>
                <button onClick={() => setShowProductModal(false)} className="text-gray-400 hover:text-gray-600 bg-gray-100 p-2 rounded-full">
                  <ChevronLeft className="w-5 h-5" />
                </button>
              </div>
              
              <form onSubmit={handleSaveProduct} className="p-6 space-y-5 overflow-y-auto">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-2 uppercase tracking-wide">Gambar Produk</label>
                  <label className="flex flex-col items-center justify-center w-full h-40 border-2 border-gray-300 border-dashed rounded-2xl cursor-pointer bg-gray-50 hover:bg-gray-100 overflow-hidden relative group">
                    {isCompressing ? (
                      <div className="flex flex-col items-center">
                        <Loader2 className="w-8 h-8 text-orange-500 animate-spin mb-2" />
                        <span className="text-sm font-medium text-gray-500">Memproses...</span>
                      </div>
                    ) : formData.image ? (
                      <>
                        <img src={formData.image} className="w-full h-full object-contain bg-white" alt="Preview" />
                        <div className="absolute inset-0 bg-black/40 flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                           <Upload className="w-8 h-8 text-white mb-1" />
                           <span className="text-xs text-white font-medium">Ganti Gambar</span>
                        </div>
                      </>
                    ) : (
                      <div className="flex flex-col items-center justify-center pt-5 pb-6">
                        <div className="bg-white p-3 rounded-full shadow-sm mb-3">
                          <Upload className="w-6 h-6 text-gray-400" />
                        </div>
                        <p className="text-sm font-bold text-gray-600">Ketuk untuk unggah</p>
                        <p className="text-xs text-gray-400 mt-1">Otomatis di-resize untuk Cloud</p>
                      </div>
                    )}
                    <input 
                      type="file" 
                      accept="image/*" 
                      className="hidden" 
                      onChange={(e) => handleImageUpload(e, (base64) => setFormData({...formData, image: base64}))} 
                    />
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1 uppercase tracking-wide">Nama Produk *</label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                      <Tag className="h-4 w-4 text-gray-400" />
                    </div>
                    <input
                      required
                      type="text"
                      value={formData.title}
                      onChange={(e) => setFormData({...formData, title: e.target.value})}
                      placeholder="Contoh: Lampu Tidur Estetik"
                      className="pl-11 w-full bg-gray-50 border border-gray-200 text-gray-800 rounded-xl px-4 py-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1 uppercase tracking-wide">Kategori</label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({...formData, category: e.target.value})}
                    className="w-full bg-gray-50 border border-gray-200 text-gray-800 rounded-xl px-4 py-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all appearance-none cursor-pointer"
                  >
                    <option value="Umum">Umum</option>
                    <option value="Kecantikan">Kecantikan & Skincare</option>
                    <option value="Fashion">Fashion & Pakaian</option>
                    <option value="Elektronik">Elektronik & Gadget</option>
                    <option value="Rumah Tangga">Rumah Tangga</option>
                    <option value="Makanan">Makanan & Minuman</option>
                    <option value="Aksesoris">Aksesoris</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1 uppercase tracking-wide">Harga</label>
                  <input
                    type="text"
                    value={formData.price}
                    onChange={(e) => setFormData({...formData, price: e.target.value})}
                    placeholder="Contoh: Rp 45.000"
                    className="w-full bg-gray-50 border border-gray-200 text-gray-800 rounded-xl px-4 py-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1 uppercase tracking-wide">URL Link Shopee *</label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                      <LinkIcon className="h-4 w-4 text-gray-400" />
                    </div>
                    <input
                      required
                      type="url"
                      value={formData.link}
                      onChange={(e) => setFormData({...formData, link: e.target.value})}
                      placeholder="https://shope.ee/..."
                      className="pl-11 w-full bg-gray-50 border border-gray-200 text-gray-800 rounded-xl px-4 py-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
                    />
                  </div>
                </div>

                <div className="pt-2 flex space-x-3 flex-shrink-0">
                  <button 
                    type="button" 
                    onClick={() => setShowProductModal(false)}
                    className="flex-1 py-3.5 px-4 bg-gray-100 text-gray-700 font-bold rounded-xl hover:bg-gray-200 transition-colors"
                  >
                    Batal
                  </button>
                  <button 
                    type="submit"
                    disabled={isCompressing}
                    className={`flex-1 py-3.5 px-4 font-bold rounded-xl transition-colors shadow-md flex justify-center items-center ${isCompressing ? 'bg-gray-300 text-gray-500' : 'bg-orange-500 text-white hover:bg-orange-600 shadow-orange-200'}`}
                  >
                    {isCompressing ? 'Memproses...' : 'Simpan Produk'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex justify-center relative">
      <div className="w-full max-w-md bg-white min-h-screen shadow-xl pb-24">
        
        <div className="bg-gradient-to-b from-orange-500 to-orange-400 pt-12 pb-8 px-6 text-center text-white rounded-b-[40px] shadow-md">
          <div className="w-24 h-24 mx-auto bg-white p-1 rounded-full shadow-xl mb-4 relative z-10">
            <img 
              src={profile.avatar} 
              alt="Profile" 
              className="w-full h-full object-cover rounded-full bg-gray-100"
            />
          </div>
          <h1 className="text-xl font-extrabold mb-1">{profile.name}</h1>
          <p className="text-sm text-orange-50 font-medium">{profile.bio}</p>
        </div>

        <div className="px-6 -mt-6 relative z-20">
          <div className="bg-white rounded-2xl shadow-lg py-1 px-2 flex items-center border border-gray-100 focus-within:ring-2 focus-within:ring-orange-200 focus-within:border-orange-400 transition-all">
            <div className="p-2">
              <Search className="w-5 h-5 text-gray-400" />
            </div>
            <input 
              type="text" 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Ketik untuk mencari produk..." 
              className="w-full text-sm outline-none text-gray-700 bg-transparent py-3 pr-4"
            />
          </div>
        </div>

        <style>{`
          .hide-scroll::-webkit-scrollbar { display: none; }
          .hide-scroll { -ms-overflow-style: none; scrollbar-width: none; }
        `}</style>

        {/* Kategori Filter */}
        <div className="mt-6 px-2 relative z-20">
          <div className="flex overflow-x-auto gap-2 px-4 pb-2 hide-scroll">
            {categories.map(cat => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`flex-shrink-0 px-4 py-2 rounded-full text-xs font-extrabold tracking-wide transition-all duration-300 ${selectedCategory === cat ? 'bg-orange-500 text-white shadow-md shadow-orange-200 scale-105' : 'bg-white text-gray-500 border border-gray-200 hover:bg-orange-50 hover:text-orange-500'}`}
              >
                {cat.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="px-5 mt-4">
          <div className="flex justify-between items-center mb-5">
            <h2 className="text-gray-800 font-extrabold text-lg">
              {searchQuery ? 'Hasil Pencarian' : (selectedCategory === 'Semua' ? 'Semua Rekomendasi' : `Kategori: ${selectedCategory}`)}
            </h2>
            <span className="text-xs font-bold text-orange-600 bg-orange-100 py-1.5 px-3 rounded-full">
              {filteredProducts.length} Items
            </span>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="text-center py-16 text-gray-400 bg-gray-50 rounded-3xl border border-dashed border-gray-200">
              <ShoppingBag className="w-12 h-12 mx-auto mb-3 text-gray-300" />
              <p className="font-medium text-sm">{searchQuery ? 'Tidak ada produk yang cocok.' : 'Etalase masih kosong.'}</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4">
              {filteredProducts.map((product) => (
                <a 
                  key={product.id} 
                  href={product.link} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="bg-white rounded-[20px] border border-gray-100 overflow-hidden shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col group"
                >
                  <div className="relative aspect-square overflow-hidden bg-gray-50 flex items-center justify-center p-2">
                    {product.image ? (
                      <img 
                        src={product.image} 
                        alt={product.title}
                        className="w-full h-full object-cover rounded-2xl group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                       <ShoppingBag className="w-10 h-10 text-gray-300" />
                    )}
                    <div className="absolute top-2 right-2 bg-black/50 backdrop-blur-md rounded-lg p-1.5 flex items-center">
                      <ShoppingBag className="w-3.5 h-3.5 text-white" />
                    </div>
                    {product.category && product.category !== 'Umum' && (
                      <div className="absolute bottom-2 left-2 bg-white/90 backdrop-blur-sm px-2 py-1 rounded-md shadow-sm">
                         <span className="text-[9px] font-bold text-orange-600 uppercase tracking-wide">{product.category}</span>
                      </div>
                    )}
                  </div>
                  <div className="p-3.5 flex flex-col flex-grow">
                    <h3 className="text-[13px] text-gray-800 font-bold line-clamp-2 leading-snug mb-2 group-hover:text-orange-500 transition-colors">
                      {product.title}
                    </h3>
                    <div className="mt-auto flex items-center justify-between">
                      <span className="text-orange-600 font-extrabold text-sm">{product.price}</span>
                      <div className="bg-orange-50 p-2 rounded-full text-orange-500 group-hover:bg-orange-500 group-hover:text-white transition-colors">
                        <ExternalLink className="w-3.5 h-3.5" />
                      </div>
                    </div>
                  </div>
                </a>
              ))}
            </div>
          )}
        </div>
      </div>

      <button 
        onClick={() => setView('login')}
        className="fixed bottom-6 right-6 bg-white/90 backdrop-blur-md p-4 rounded-full text-gray-400 hover:text-orange-500 shadow-[0_8px_30px_rgb(0,0,0,0.12)] border border-gray-100 z-50 transition-all hover:scale-110 flex items-center justify-center"
        title="Buka Dasbor Admin"
      >
        <Lock className="w-5 h-5" />
      </button>
    </div>
  );
}