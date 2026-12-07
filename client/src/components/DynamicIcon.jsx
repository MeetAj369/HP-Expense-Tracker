import React from 'react';
import {
  Utensils, ShoppingBag, Car, Fuel, Receipt, TrendingUp, Film,
  HeartPulse, Home, ShoppingCart, BookOpen, Plane, Tv, Sparkles,
  MoreHorizontal, Briefcase, Laptop, Store, Gift, Landmark,
  PlusCircle, Smartphone, Banknote, CreditCard, Globe, Wallet,
  Repeat, FileText, PiggyBank, ShieldCheck, Mountain, Music,
  Wifi, Package, Tag, HelpCircle
} from 'lucide-react';

const ICON_MAP = {
  utensils: Utensils,
  'shopping-bag': ShoppingBag,
  car: Car,
  fuel: Fuel,
  receipt: Receipt,
  'trending-up': TrendingUp,
  film: Film,
  'heart-pulse': HeartPulse,
  home: Home,
  'shopping-cart': ShoppingCart,
  'book-open': BookOpen,
  plane: Plane,
  tv: Tv,
  sparkles: Sparkles,
  'more-horizontal': MoreHorizontal,
  briefcase: Briefcase,
  laptop: Laptop,
  store: Store,
  gift: Gift,
  landmark: Landmark,
  'plus-circle': PlusCircle,
  smartphone: Smartphone,
  banknote: Banknote,
  'credit-card': CreditCard,
  globe: Globe,
  wallet: Wallet,
  repeat: Repeat,
  'file-text': FileText,
  'piggy-bank': PiggyBank,
  'shield-check': ShieldCheck,
  mountain: Mountain,
  music: Music,
  wifi: Wifi,
  package: Package,
  tag: Tag,
};

export default function DynamicIcon({ name, className = 'w-4 h-4', style }) {
  const Icon = ICON_MAP[name] || ICON_MAP.tag || HelpCircle;
  return <Icon className={className} style={style} />;
}
