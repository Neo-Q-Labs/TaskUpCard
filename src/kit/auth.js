/* Stand-in for TVA's AuthContext: the kit reads `user` from it. Keystone fills it in main.jsx. */
import { createContext, useContext } from 'react';
export const AuthContext = createContext({ user: null });
export const useAuth = () => useContext(AuthContext);
