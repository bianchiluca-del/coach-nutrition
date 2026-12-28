import React, { Fragment, useState, useEffect, useRef, useMemo } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { DecodeHintType, BarcodeFormat } from '@zxing/library';
import { stopScannerControls } from './lib/scannerControls.js';

// Lecteur de codes-barres 1D produits (EAN-13, EAN-8, UPC) — pas du QR.
const buildBarcodeReader = () => {
  const hints = new Map();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [
    BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E,
  ]);
  hints.set(DecodeHintType.TRY_HARDER, true);
  // 2e arg = options : scan ~10x/s (au lieu de 2x/s par defaut)
  return new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 100, delayBetweenScanSuccess: 500 });
};
import {
  Check, X, Send, RotateCcw, Loader2, Sparkles, ChevronDown, ChevronUp,
  Plus, Edit3, Trash2, ArrowRight, ArrowUp, ArrowDown, MessageCircle, AlertCircle, Brain,
  Repeat, CheckCircle2, LogOut, Mic, MicOff, Volume2, VolumeX,
  NotebookPen, UtensilsCrossed, ChefHat, TrendingUp, Ruler, Settings, CalendarDays, HelpCircle, ChevronRight
} from 'lucide-react';

// Fenêtre d'historique lue pour le parcours (série, XP, niveaux).
const PROGRESSION_WINDOW_DAYS = 180;
import { supabase } from './lib/supabaseClient';
import AccountSettings from './components/AccountSettings.jsx';
import { CreditsBadge, CreditsModal, PaymentNotice, useAiCredits } from './components/AiCredits.jsx';
import { buildAiContext, creditErrorMessage, needsCreditsBeforeCall, taskTypeForQuestion } from './lib/aiCredits.js';
import CoachDashboard from './components/CoachDashboard.jsx';
import ClientCoachAccess from './components/ClientCoachAccess.jsx';
import RecipeCalculator from './components/RecipeCalculator.jsx';
import { MacroSummary, MealIcon, MealRecipeStrip, PlanMealCard, RemainingDayCard, planTotals } from './components/RecipeKit.jsx';
import WeekPlanner, { plannedForDay } from './components/WeekPlanner.jsx';
import { PlanReasons } from './components/PlanReasons.jsx';
import CycleCard from './components/CycleCard.jsx';
import HormoneComplement, { HormoneComplementCard } from './components/HormoneComplement.jsx';
import GoalReview, { GoalReviewCard } from './components/GoalReview.jsx';
import PlanFeedback, { PlanFeedbackCard } from './components/PlanFeedback.jsx';
import PlanUpdateNotice from './components/PlanUpdateNotice.jsx';
import { needsHormoneComplement } from './lib/onboardingPlan';
import { saveCycleStart as saveCycleStartCloud } from './lib/cloudSync';
import { cycleInfo, cycleLengthOf, readCycleStart, suggestsCycleMode, tracksCycle } from './lib/cycle.js';
import AdherencePanel from './components/AdherencePanel.jsx';
import SupplementsCard from './components/SupplementsCard.jsx';
import DailyTipModal from './components/DailyTipModal.jsx';
import AnnouncementModal from './components/AnnouncementModal.jsx';
import { nextAnnouncement, readSeenAnnouncements } from './lib/announcements.js';
import GuidedTour from './components/GuidedTour.jsx';
import { HIDE_JOURNEY_KEY, JourneyCard, JourneyCelebration, JourneySheet, LowIntakeNote } from './components/DailyJourney.jsx';
import { buildProgression } from './lib/progression.js';
import { lowIntakePattern } from './lib/wellbeing.js';
import { hasSeenTour, markTourSeen } from './lib/tour.js';
import { buildBatchTourSteps } from './lib/tourSteps.js';
const BATCH_TOUR_STEPS = buildBatchTourSteps();
const BATCH_TOUR_KEY = 'coach-nutrition:batch-tour-seen';
import RemindersCard, { remindersPromptDismissed } from './components/RemindersCard.jsx';
import { syncReminderSnapshot } from './lib/pushReminders';
import { buildPreferences, featuredAvoidLists, friendlyQty, mealMacros } from './lib/recipeEngine.js';
import { PORTION_CHOICES, applyRecipe, isRecipeItem, portionLabel, undoRecipe } from './lib/recipeJournal.js';
import { buildAdherenceHistory, targetForPlan } from './lib/adherence.js';
import { deleteFoodFavorite, favoriteToEntry, loadFoodFavorites, saveFoodFavorite } from './lib/foodFavorites';
import { localDateKey, longDayLabel, previousDateKeys, shortDayLabel } from './lib/date';
import { transferModeConsumption } from './lib/modeCarryover';
import { getProgressReport, getProspectPhase, getWeighInAction, getWeighInReminder, isWeighInDay } from './lib/prospectJourney';
import { buildAiHealthContext, getHealthAdvisory, hasRelevantHealthContext } from './lib/healthContext';
import { validateAiAnalysis } from './lib/aiActionValidator';
import {
  loadCloudSnapshot,
  loadDailyHistory,
  loadDailyState,
  saveDailyStates,
  saveNutritionProfile,
  savePreferences,
  saveTracking,
} from './lib/cloudSync';
import { reportAppError } from './lib/monitoring';
import { parseQty, portionFor, portionShortcuts, realCountFromInput, realUnitLabel } from './lib/portions';

// Parse la valeur en grammes depuis une string comme "120 g", "400g", "2 pieces" etc.
function parseGrams(qtyStr) {
  if (!qtyStr) return null;
  const m = String(qtyStr).match(/^(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : null;
}

// ===== BASE DE DONNÉES ALIMENTS (per 100g) — 863 aliments =====
const ALIMENTS_DB = {
  proteines: [
    {name:'Blanc de poulet', cal:111.0, p:24.0, g:0.0, l:1.2},
    {name:'Aiguillette de poulet', cal:111.0, p:24.0, g:0.0, l:1.2},
    {name:'Cuisse de poulet', cal:177.0, p:19.0, g:0.0, l:11.0},
    {name:'Pilon de poulet', cal:172.0, p:19.0, g:0.0, l:10.0},
    {name:'Aile de poulet', cal:200.0, p:18.0, g:0.0, l:14.0},
    {name:'Blanc de dinde', cal:109.0, p:24.0, g:0.0, l:1.0},
    {name:'Escalope de dinde', cal:109.0, p:24.0, g:0.0, l:1.0},
    {name:'Cuisse de dinde', cal:150.0, p:20.0, g:0.0, l:8.0},
    {name:'Magret de canard', cal:200.0, p:20.0, g:0.0, l:13.0},
    {name:'Cuisse de canard confite', cal:230.0, p:20.0, g:0.0, l:17.0},
    {name:'Filet mignon de porc', cal:120.0, p:22.0, g:0.0, l:3.0},
    {name:'Cote de porc', cal:242.0, p:20.0, g:0.0, l:18.0},
    {name:'Roti de porc degraisse', cal:145.0, p:21.0, g:0.0, l:6.0},
    {name:'Echine de porc', cal:250.0, p:18.0, g:0.0, l:20.0},
    {name:'Jarret de porc', cal:180.0, p:22.0, g:0.0, l:10.0},
    {name:'Noix de veau', cal:118.0, p:22.0, g:0.0, l:2.5},
    {name:'Escalope de veau', cal:114.0, p:22.0, g:0.0, l:2.0},
    {name:'Cote de veau', cal:168.0, p:21.0, g:0.0, l:9.0},
    {name:'Steak hache 5%', cal:133.0, p:21.0, g:0.0, l:5.0},
    {name:'Steak hache 10%', cal:176.0, p:20.0, g:0.0, l:10.0},
    {name:'Steak hache 15%', cal:215.0, p:19.0, g:0.0, l:15.0},
    {name:'Steak hache 20%', cal:254.0, p:18.0, g:0.0, l:20.0},
    {name:'Filet de boeuf', cal:126.0, p:22.0, g:0.0, l:4.0},
    {name:'Rumsteck', cal:127.0, p:22.0, g:0.0, l:4.0},
    {name:'Tende de tranche', cal:125.0, p:22.0, g:0.0, l:4.0},
    {name:'Rosbif', cal:125.0, p:22.0, g:0.0, l:4.0},
    {name:'Bavette', cal:145.0, p:22.0, g:0.0, l:7.0},
    {name:'Onglet', cal:165.0, p:21.0, g:0.0, l:10.0},
    {name:'Faux-filet', cal:185.0, p:21.0, g:0.0, l:12.0},
    {name:'Entrecote', cal:225.0, p:20.0, g:0.0, l:17.0},
    {name:'Carpaccio de boeuf', cal:120.0, p:22.0, g:0.0, l:4.0},
    {name:"Gigot d'agneau", cal:230.0, p:20.0, g:0.0, l:16.0},
    {name:"Cote d'agneau", cal:280.0, p:18.0, g:0.0, l:23.0},
    {name:"Souris d'agneau", cal:240.0, p:20.0, g:0.0, l:17.0},
    {name:'Lapin', cal:150.0, p:21.0, g:0.0, l:7.0},
    {name:'Viande de cheval', cal:110.0, p:21.0, g:0.0, l:2.5},
    {name:'Foie de boeuf', cal:135.0, p:20.0, g:4.0, l:4.0},
    {name:'Foie de volaille', cal:124.0, p:19.0, g:1.0, l:5.0},
    {name:'Cordon bleu', cal:240.0, p:15.0, g:12.0, l:15.0},
    {name:'Merguez', cal:280.0, p:15.0, g:2.0, l:24.0},
    {name:'Chipolata', cal:280.0, p:13.0, g:1.0, l:25.0},
    {name:'Saucisse de Toulouse', cal:290.0, p:14.0, g:1.0, l:26.0},
    {name:'Boudin noir', cal:380.0, p:14.0, g:3.0, l:35.0},
    {name:'Jambon blanc degraisse', cal:114.0, p:20.0, g:1.0, l:3.0},
    {name:'Jambon de dinde', cal:104.0, p:21.0, g:1.0, l:2.0},
    {name:'Jambon de poulet', cal:102.0, p:21.0, g:1.0, l:1.5},
    {name:'Jambon cru', cal:240.0, p:27.0, g:0.5, l:14.0},
    {name:'Jambon de Bayonne', cal:230.0, p:27.0, g:0.5, l:13.0},
    {name:'Bresaola', cal:151.0, p:32.0, g:0.0, l:2.0},
    {name:'Viande des Grisons', cal:155.0, p:35.0, g:0.0, l:2.0},
    {name:'Bacon', cal:215.0, p:22.0, g:1.0, l:14.0},
    {name:'Lardons', cal:280.0, p:14.0, g:1.0, l:25.0},
    {name:'Lardons alleges', cal:180.0, p:18.0, g:1.0, l:12.0},
    {name:'Saucisson sec', cal:460.0, p:24.0, g:2.0, l:40.0},
    {name:'Chorizo', cal:450.0, p:24.0, g:2.0, l:38.0},
    {name:'Rosette', cal:420.0, p:22.0, g:1.0, l:37.0},
    {name:'Mortadelle', cal:310.0, p:15.0, g:1.0, l:27.0},
    {name:'Pate de campagne', cal:280.0, p:13.0, g:2.0, l:24.0},
    {name:'Rillettes', cal:400.0, p:15.0, g:0.0, l:38.0},
    {name:'Terrine', cal:250.0, p:13.0, g:2.0, l:22.0},
    {name:'Andouille', cal:200.0, p:18.0, g:2.0, l:13.0},
    {name:'Cabillaud', cal:82.0, p:18.0, g:0.0, l:0.7},
    {name:'Colin', cal:85.0, p:18.0, g:0.0, l:1.0},
    {name:'Lieu noir', cal:90.0, p:19.0, g:0.0, l:1.0},
    {name:'Merlu', cal:86.0, p:18.0, g:0.0, l:1.0},
    {name:'Sole', cal:83.0, p:18.0, g:0.0, l:1.0},
    {name:'Dorade', cal:96.0, p:20.0, g:0.0, l:2.0},
    {name:'Bar', cal:97.0, p:20.0, g:0.0, l:2.0},
    {name:'Limande', cal:78.0, p:17.0, g:0.0, l:1.0},
    {name:'Plie', cal:79.0, p:17.0, g:0.0, l:1.0},
    {name:'Raie', cal:90.0, p:20.0, g:0.0, l:1.0},
    {name:'Julienne', cal:80.0, p:18.0, g:0.0, l:0.8},
    {name:'Eglefin', cal:80.0, p:18.0, g:0.0, l:0.5},
    {name:'Lotte', cal:76.0, p:16.0, g:0.0, l:0.7},
    {name:'Rouget', cal:115.0, p:19.0, g:0.0, l:4.0},
    {name:'Saint-Pierre', cal:95.0, p:19.0, g:0.0, l:2.0},
    {name:'Espadon', cal:140.0, p:20.0, g:0.0, l:6.0},
    {name:'Fletan', cal:110.0, p:21.0, g:0.0, l:2.5},
    {name:'Thon frais', cal:132.0, p:28.0, g:0.0, l:1.0},
    {name:'Thon au naturel egoutte', cal:116.0, p:26.0, g:0.0, l:1.0},
    {name:"Thon a l'huile egoutte", cal:190.0, p:25.0, g:0.0, l:10.0},
    {name:'Saumon', cal:208.0, p:22.0, g:0.0, l:13.0},
    {name:'Saumon fume', cal:184.0, p:25.0, g:0.0, l:10.0},
    {name:'Truite', cal:190.0, p:22.0, g:0.0, l:11.0},
    {name:'Truite fumee', cal:160.0, p:24.0, g:0.0, l:7.0},
    {name:'Maquereau', cal:205.0, p:20.0, g:0.0, l:14.0},
    {name:'Sardines', cal:208.0, p:25.0, g:0.0, l:11.0},
    {name:"Sardines a l'huile", cal:220.0, p:24.0, g:0.0, l:14.0},
    {name:'Hareng', cal:220.0, p:18.0, g:0.0, l:16.0},
    {name:'Hareng fume', cal:215.0, p:20.0, g:0.0, l:15.0},
    {name:'Anchois', cal:130.0, p:20.0, g:0.0, l:5.0},
    {name:'Surimi', cal:95.0, p:8.0, g:12.0, l:1.0},
    {name:'Crevettes', cal:99.0, p:24.0, g:0.0, l:0.5},
    {name:'Gambas', cal:90.0, p:20.0, g:0.0, l:1.0},
    {name:'Saint-Jacques', cal:88.0, p:17.0, g:2.0, l:1.0},
    {name:'Moules', cal:86.0, p:12.0, g:4.0, l:2.0},
    {name:'Calamars', cal:92.0, p:16.0, g:3.0, l:1.0},
    {name:'Poulpe', cal:82.0, p:15.0, g:2.0, l:1.0},
    {name:'Huitres', cal:68.0, p:9.0, g:4.0, l:2.0},
    {name:'Crabe', cal:83.0, p:18.0, g:0.0, l:1.0},
    {name:'Homard', cal:90.0, p:19.0, g:0.0, l:1.0},
    {name:'Langoustine', cal:90.0, p:20.0, g:0.0, l:1.0},
    {name:'Bulots', cal:100.0, p:21.0, g:3.0, l:0.5},
    {name:'Oeuf entier', cal:143.0, p:13.0, g:1.0, l:10.0},
    {name:"Blanc d'oeuf", cal:52.0, p:11.0, g:0.7, l:0.0},
    {name:"Jaune d'oeuf", cal:322.0, p:16.0, g:0.6, l:28.0},
    {name:'Oeuf de caille', cal:158.0, p:13.0, g:0.4, l:11.0},
    {name:'Omelette nature', cal:154.0, p:11.0, g:1.0, l:12.0},
    {name:'Tofu nature', cal:120.0, p:12.0, g:2.0, l:7.0},
    {name:'Tofu ferme', cal:145.0, p:16.0, g:2.0, l:8.0},
    {name:'Tofu soyeux', cal:55.0, p:6.0, g:2.0, l:3.0},
    {name:'Tofu fume', cal:150.0, p:16.0, g:2.0, l:9.0},
    {name:'Tempeh', cal:190.0, p:19.0, g:9.0, l:11.0},
    {name:'Seitan', cal:130.0, p:25.0, g:4.0, l:2.0},
    {name:'Edamame', cal:121.0, p:12.0, g:9.0, l:5.0},
    {name:'Proteine de soja texturee (seche)', cal:345.0, p:50.0, g:30.0, l:1.0},
    {name:'Steak vegetal soja', cal:170.0, p:17.0, g:6.0, l:8.0},
    {name:'Falafel', cal:330.0, p:13.0, g:32.0, l:18.0},
    {name:'Whey isolate', cal:370.0, p:85.0, g:3.0, l:1.0},
    {name:'Whey concentree', cal:400.0, p:78.0, g:7.0, l:6.0},
    {name:'Caseine', cal:360.0, p:80.0, g:5.0, l:2.0},
    {name:'Proteine vegetale poudre', cal:370.0, p:75.0, g:8.0, l:4.0},
    {name:'Proteine de pois poudre', cal:380.0, p:80.0, g:5.0, l:5.0},
    {name:'Gainer poudre', cal:380.0, p:25.0, g:55.0, l:6.0},
    {name:'Barre proteinee', cal:350.0, p:32.0, g:30.0, l:10.0},
    {name:'Haddock fume', cal:100.0, p:23.0, g:0.0, l:1.0},
    {name:'Tilapia', cal:96.0, p:20.0, g:0.0, l:2.0},
    {name:'Pangasius', cal:90.0, p:15.0, g:0.0, l:3.0},
    {name:'Perche', cal:91.0, p:19.0, g:0.0, l:1.5},
    {name:'Sandre', cal:83.0, p:19.0, g:0.0, l:0.7},
    {name:'Brochet', cal:80.0, p:18.0, g:0.0, l:0.7},
    {name:'Carrelet', cal:79.0, p:17.0, g:0.0, l:1.0},
    {name:'Lieu jaune', cal:90.0, p:19.0, g:0.0, l:1.0},
    {name:'Merou', cal:92.0, p:20.0, g:0.0, l:1.0},
    {name:'Vivaneau', cal:100.0, p:20.0, g:0.0, l:1.5},
    {name:'Saumon mi-cuit', cal:220.0, p:22.0, g:0.0, l:15.0},
    {name:'Oeufs de saumon', cal:250.0, p:29.0, g:3.0, l:13.0},
    {name:'Tarama', cal:480.0, p:9.0, g:4.0, l:47.0},
    {name:'Foie gras', cal:460.0, p:9.0, g:4.0, l:45.0},
    {name:'Rollmops', cal:180.0, p:14.0, g:4.0, l:12.0},
    {name:'Coppa', cal:380.0, p:28.0, g:1.0, l:30.0},
    {name:'Pancetta', cal:300.0, p:15.0, g:1.0, l:27.0},
    {name:'Speck', cal:280.0, p:26.0, g:0.5, l:19.0},
    {name:'Magret seche', cal:350.0, p:30.0, g:1.0, l:26.0},
    {name:'Gesier confit', cal:140.0, p:27.0, g:1.0, l:4.0},
    {name:'Hache de dinde', cal:150.0, p:19.0, g:0.0, l:8.0},
    {name:'Hache de poulet', cal:143.0, p:20.0, g:0.0, l:7.0},
    {name:'Boulettes de boeuf', cal:240.0, p:16.0, g:6.0, l:17.0},
    {name:'Saute de porc', cal:150.0, p:22.0, g:0.0, l:7.0},
    {name:'Travers de porc', cal:280.0, p:17.0, g:0.0, l:24.0},
    {name:'Escalope panee (cuite)', cal:220.0, p:15.0, g:14.0, l:12.0},
    {name:'Brochette de poulet marinee', cal:130.0, p:22.0, g:2.0, l:4.0},
    {name:'Proteine de chanvre poudre', cal:380.0, p:50.0, g:10.0, l:10.0},
    {name:'Spiruline', cal:290.0, p:57.0, g:24.0, l:8.0},
    {name:'Tofu lacto-fermente', cal:130.0, p:13.0, g:2.0, l:8.0},
    {name:'Hache vegetal', cal:180.0, p:18.0, g:5.0, l:9.0},
    {name:'Boulettes vegetales', cal:200.0, p:15.0, g:8.0, l:11.0},
    {name:'Nuggets vege', cal:220.0, p:13.0, g:15.0, l:12.0},
    {name:'Galette de pois chiches', cal:250.0, p:9.0, g:30.0, l:10.0},
  ],
  fromages: [
    {name:'Carre Frais 0%', cal:25.0, p:4.0, g:2.0, l:0.0},
    {name:'Carre Frais', cal:91.0, p:8.0, g:3.0, l:6.0},
    {name:'Fromage de chevre frais', cal:220.0, p:14.0, g:2.0, l:17.0},
    {name:'Buche de chevre', cal:290.0, p:20.0, g:1.0, l:23.0},
    {name:'Chevre sec', cal:360.0, p:25.0, g:1.0, l:29.0},
    {name:'Crottin de Chavignol', cal:290.0, p:19.0, g:1.0, l:24.0},
    {name:'Camembert', cal:265.0, p:20.0, g:0.5, l:21.0},
    {name:'Brie', cal:280.0, p:21.0, g:0.5, l:23.0},
    {name:'Coulommiers', cal:280.0, p:20.0, g:1.0, l:23.0},
    {name:'Caprice des Dieux', cal:310.0, p:16.0, g:1.0, l:27.0},
    {name:'Saint Moret', cal:245.0, p:7.0, g:4.0, l:24.0},
    {name:'Tartare nature', cal:250.0, p:7.0, g:4.0, l:25.0},
    {name:'Boursin', cal:410.0, p:8.0, g:3.0, l:40.0},
    {name:'Kiri', cal:305.0, p:10.0, g:4.0, l:28.0},
    {name:'Vache Qui Rit', cal:270.0, p:11.0, g:6.0, l:22.0},
    {name:'Cancoillotte', cal:120.0, p:12.0, g:3.0, l:7.0},
    {name:'Babybel classique', cal:290.0, p:22.0, g:0.0, l:22.0},
    {name:'Mozzarella', cal:255.0, p:18.0, g:1.0, l:20.0},
    {name:'Burrata', cal:300.0, p:12.0, g:2.0, l:27.0},
    {name:'Ricotta', cal:174.0, p:11.0, g:3.0, l:13.0},
    {name:'Feta', cal:265.0, p:14.0, g:4.0, l:21.0},
    {name:'Halloumi', cal:320.0, p:22.0, g:2.0, l:25.0},
    {name:'Provolone', cal:350.0, p:26.0, g:2.0, l:27.0},
    {name:'Mascarpone', cal:355.0, p:4.0, g:4.0, l:37.0},
    {name:'Emmental', cal:380.0, p:28.0, g:1.0, l:29.0},
    {name:'Gruyere', cal:410.0, p:29.0, g:0.0, l:33.0},
    {name:'Comte', cal:415.0, p:28.0, g:0.0, l:34.0},
    {name:'Beaufort', cal:410.0, p:27.0, g:0.0, l:33.0},
    {name:'Cantal', cal:385.0, p:25.0, g:1.0, l:31.0},
    {name:'Tomme de Savoie', cal:330.0, p:25.0, g:1.0, l:25.0},
    {name:'Tomme de chevre', cal:360.0, p:24.0, g:1.0, l:29.0},
    {name:'Mimolette', cal:380.0, p:26.0, g:0.0, l:30.0},
    {name:'Edam', cal:330.0, p:25.0, g:1.0, l:25.0},
    {name:'Leerdammer', cal:370.0, p:27.0, g:0.0, l:29.0},
    {name:'Gouda', cal:360.0, p:25.0, g:2.0, l:28.0},
    {name:'Cheddar', cal:410.0, p:25.0, g:1.0, l:34.0},
    {name:'Parmesan', cal:392.0, p:35.0, g:3.0, l:28.0},
    {name:'Pecorino', cal:390.0, p:28.0, g:1.0, l:30.0},
    {name:'Ossau-Iraty', cal:400.0, p:26.0, g:0.0, l:33.0},
    {name:'Saint-Nectaire', cal:340.0, p:24.0, g:1.0, l:27.0},
    {name:'Morbier', cal:350.0, p:22.0, g:0.0, l:29.0},
    {name:'Raclette', cal:350.0, p:23.0, g:1.0, l:28.0},
    {name:'Reblochon', cal:330.0, p:21.0, g:1.0, l:27.0},
    {name:'Munster', cal:320.0, p:20.0, g:1.0, l:26.0},
    {name:'Maroilles', cal:340.0, p:20.0, g:1.0, l:28.0},
    {name:"Pont-l'Eveque", cal:330.0, p:21.0, g:1.0, l:27.0},
    {name:'Livarot', cal:290.0, p:20.0, g:1.0, l:23.0},
    {name:'Epoisses', cal:320.0, p:18.0, g:1.0, l:27.0},
    {name:'Chaource', cal:320.0, p:17.0, g:1.0, l:28.0},
    {name:'Vacherin', cal:320.0, p:18.0, g:1.0, l:27.0},
    {name:'Saint-Marcellin', cal:280.0, p:16.0, g:1.0, l:24.0},
    {name:'Brillat-Savarin', cal:480.0, p:12.0, g:2.0, l:47.0},
    {name:'Roquefort', cal:370.0, p:21.0, g:2.0, l:31.0},
    {name:"Bleu d'Auvergne", cal:350.0, p:20.0, g:2.0, l:29.0},
    {name:"Fourme d'Ambert", cal:330.0, p:19.0, g:2.0, l:27.0},
    {name:'Saint-Agur', cal:370.0, p:19.0, g:1.0, l:33.0},
    {name:'Gorgonzola', cal:330.0, p:19.0, g:0.0, l:28.0},
    {name:'Stilton', cal:410.0, p:24.0, g:0.0, l:35.0},
    {name:'Port-Salut', cal:330.0, p:23.0, g:0.0, l:27.0},
    {name:'Saint-Paulin', cal:300.0, p:24.0, g:0.0, l:23.0},
    {name:'Tomme noire', cal:330.0, p:24.0, g:1.0, l:26.0},
    {name:'Chevre cendre', cal:290.0, p:19.0, g:1.0, l:24.0},
    {name:'Fromage a tartiner allege', cal:130.0, p:11.0, g:5.0, l:7.0},
    {name:'Tomme de brebis', cal:400.0, p:26.0, g:0.0, l:33.0},
    {name:'Manchego', cal:390.0, p:27.0, g:0.5, l:32.0},
    {name:'Apericube', cal:280.0, p:18.0, g:2.0, l:22.0},
    {name:'Vache Qui Rit light', cal:180.0, p:13.0, g:8.0, l:10.0},
    {name:'Tete de moine', cal:410.0, p:26.0, g:0.0, l:34.0},
    {name:'Appenzeller', cal:400.0, p:27.0, g:0.0, l:33.0},
    {name:'Sbrinz', cal:420.0, p:30.0, g:0.0, l:34.0},
    {name:'Fromage de brebis frais', cal:215.0, p:13.0, g:3.0, l:16.0},
  ],
  laitiers: [
    {name:'Skyr nature', cal:63.0, p:11.0, g:4.0, l:0.2},
    {name:'Skyr vanille', cal:70.0, p:10.0, g:6.0, l:0.2},
    {name:'Skyr a boire', cal:60.0, p:8.0, g:6.0, l:0.2},
    {name:'Fromage blanc 0%', cal:47.0, p:8.0, g:4.0, l:0.2},
    {name:'Fromage blanc 3%', cal:73.0, p:7.5, g:4.0, l:3.0},
    {name:'Fromage blanc 40%MG', cal:115.0, p:7.0, g:4.0, l:8.0},
    {name:'Fromage blanc battu nature', cal:75.0, p:7.5, g:4.0, l:3.0},
    {name:'Faisselle', cal:75.0, p:7.0, g:4.0, l:3.0},
    {name:'Petit-suisse 0%', cal:75.0, p:11.0, g:4.0, l:0.2},
    {name:'Petit-suisse nature', cal:142.0, p:9.0, g:4.0, l:9.0},
    {name:'Cottage cheese', cal:98.0, p:11.0, g:3.4, l:4.3},
    {name:'Yaourt nature', cal:61.0, p:3.5, g:5.0, l:3.3},
    {name:'Yaourt nature 0%', cal:45.0, p:4.5, g:6.0, l:0.1},
    {name:'Yaourt grec 0%', cal:57.0, p:10.0, g:4.0, l:0.2},
    {name:'Yaourt grec entier', cal:97.0, p:9.0, g:4.0, l:5.0},
    {name:'Yaourt a la grecque', cal:120.0, p:4.0, g:8.0, l:8.0},
    {name:'Yaourt aux fruits', cal:90.0, p:3.5, g:15.0, l:2.0},
    {name:'Yaourt a boire', cal:70.0, p:3.0, g:12.0, l:1.5},
    {name:'Kefir', cal:40.0, p:3.3, g:4.0, l:1.0},
    {name:'Lait ecreme', cal:35.0, p:3.4, g:5.0, l:0.1},
    {name:'Lait demi-ecreme', cal:46.0, p:3.3, g:4.8, l:1.5},
    {name:'Lait entier', cal:64.0, p:3.2, g:4.8, l:3.6},
    {name:'Lait en poudre ecreme', cal:360.0, p:35.0, g:52.0, l:1.0},
    {name:'Lait concentre non sucre', cal:135.0, p:7.0, g:10.0, l:7.5},
    {name:'Lait concentre sucre', cal:330.0, p:8.0, g:55.0, l:8.0},
    {name:'Creme dessert', cal:120.0, p:3.0, g:19.0, l:4.0},
    {name:'Riz au lait', cal:130.0, p:3.5, g:22.0, l:3.0},
    {name:'Flan / creme caramel', cal:110.0, p:3.0, g:19.0, l:2.5},
    {name:'Yaourt soja nature', cal:50.0, p:4.0, g:2.0, l:2.5},
    {name:'Yaourt coco', cal:130.0, p:1.5, g:10.0, l:9.0},
    {name:"Lait d'amande nss", cal:14.0, p:0.4, g:0.3, l:1.1},
    {name:'Lait de soja nature', cal:42.0, p:3.3, g:1.0, l:1.8},
    {name:"Lait d'avoine", cal:45.0, p:1.0, g:7.0, l:1.5},
    {name:'Boisson de riz', cal:50.0, p:0.1, g:10.0, l:1.0},
    {name:'Lait de coco (conserve)', cal:190.0, p:2.0, g:3.0, l:19.0},
    {name:'Lait ribot / babeurre', cal:40.0, p:3.3, g:4.7, l:0.9},
    {name:'Lait de chevre', cal:70.0, p:3.4, g:4.4, l:4.1},
    {name:'Lait de brebis', cal:95.0, p:5.5, g:4.8, l:6.0},
    {name:'Lait sans lactose', cal:46.0, p:3.3, g:4.8, l:1.5},
    {name:'Yaourt 0% aromatise', cal:50.0, p:4.3, g:8.0, l:0.1},
    {name:'Yaourt brasse', cal:80.0, p:3.5, g:13.0, l:1.5},
    {name:'Skyr aux fruits', cal:70.0, p:9.0, g:8.0, l:0.2},
    {name:'Fromage blanc aux fruits', cal:90.0, p:6.0, g:12.0, l:2.0},
    {name:'Creme dessert proteinee', cal:80.0, p:8.0, g:9.0, l:1.0},
    {name:'Yaourt vegetal amande', cal:60.0, p:1.0, g:6.0, l:3.0},
    {name:'Lait de noisette', cal:30.0, p:0.4, g:3.0, l:1.6},
    {name:'Boisson soja chocolat', cal:75.0, p:3.0, g:11.0, l:2.0},
    {name:'Mousse au chocolat', cal:200.0, p:4.0, g:25.0, l:9.0},
  ],
  legumes: [
    {name:'Artichaut', cal:47.0, p:3.3, g:10.5, l:0.2},
    {name:'Asperge', cal:24.0, p:2.7, g:2.0, l:0.3},
    {name:'Aubergine', cal:25.0, p:1.0, g:4.8, l:0.2},
    {name:'Avocat', cal:169.0, p:2.0, g:1.8, l:15.4},
    {name:'Betterave cuite', cal:42.0, p:1.5, g:8.4, l:0.1},
    {name:'Blette', cal:21.0, p:1.8, g:2.7, l:0.2},
    {name:'Brocoli', cal:34.0, p:2.8, g:4.4, l:0.4},
    {name:'Carotte', cal:36.0, p:0.8, g:7.7, l:0.2},
    {name:'Celeri branche', cal:18.0, p:0.9, g:2.5, l:0.2},
    {name:'Celeri rave', cal:32.0, p:1.2, g:5.0, l:0.3},
    {name:'Champignon de Paris', cal:22.0, p:3.1, g:0.8, l:0.3},
    {name:'Champignon shiitake', cal:35.0, p:2.5, g:5.0, l:0.5},
    {name:'Champignon pleurote', cal:33.0, p:3.3, g:4.0, l:0.4},
    {name:'Cepe', cal:30.0, p:3.5, g:3.0, l:0.4},
    {name:'Girolle', cal:25.0, p:2.0, g:3.0, l:0.4},
    {name:'Chou blanc', cal:28.0, p:1.4, g:4.9, l:0.2},
    {name:'Chou chinois', cal:16.0, p:1.2, g:1.8, l:0.2},
    {name:'Chou fleur', cal:24.0, p:1.9, g:2.4, l:0.3},
    {name:'Chou kale', cal:43.0, p:3.3, g:5.2, l:0.7},
    {name:'Chou rouge', cal:31.0, p:1.4, g:5.1, l:0.2},
    {name:'Chou de Bruxelles', cal:43.0, p:3.4, g:5.2, l:0.5},
    {name:'Chou romanesco', cal:30.0, p:2.7, g:3.0, l:0.4},
    {name:'Chou-rave', cal:27.0, p:1.7, g:4.0, l:0.1},
    {name:'Concombre', cal:15.0, p:0.7, g:2.2, l:0.1},
    {name:'Cornichon', cal:14.0, p:0.5, g:1.9, l:0.2},
    {name:'Courge butternut', cal:45.0, p:1.0, g:8.8, l:0.1},
    {name:'Courge spaghetti', cal:30.0, p:0.6, g:6.0, l:0.3},
    {name:'Courgette', cal:17.0, p:1.2, g:2.1, l:0.3},
    {name:'Endive', cal:17.0, p:1.3, g:1.5, l:0.2},
    {name:'Epinards', cal:23.0, p:2.7, g:1.4, l:0.4},
    {name:'Fenouil', cal:23.0, p:1.2, g:3.0, l:0.2},
    {name:'Feve fraiche', cal:60.0, p:5.0, g:8.0, l:0.6},
    {name:'Haricots verts', cal:31.0, p:1.8, g:4.1, l:0.2},
    {name:'Haricot beurre', cal:30.0, p:1.8, g:4.0, l:0.2},
    {name:'Laitue', cal:14.0, p:1.2, g:1.3, l:0.2},
    {name:'Mache', cal:19.0, p:2.0, g:1.3, l:0.4},
    {name:'Navet', cal:28.0, p:0.9, g:5.1, l:0.2},
    {name:'Oignon', cal:40.0, p:1.1, g:7.9, l:0.1},
    {name:'Echalote', cal:75.0, p:2.5, g:16.0, l:0.2},
    {name:'Ail', cal:130.0, p:6.0, g:28.0, l:0.5},
    {name:'Gingembre frais', cal:80.0, p:1.8, g:15.0, l:0.8},
    {name:'Patisson', cal:18.0, p:1.2, g:2.7, l:0.2},
    {name:'Panais', cal:75.0, p:1.2, g:13.0, l:0.5},
    {name:'Rutabaga', cal:35.0, p:1.0, g:8.0, l:0.2},
    {name:'Salsifis', cal:70.0, p:1.5, g:13.0, l:0.3},
    {name:'Petit pois', cal:81.0, p:5.4, g:10.6, l:0.4},
    {name:'Poireau', cal:31.0, p:1.6, g:5.0, l:0.3},
    {name:'Poivron rouge', cal:31.0, p:1.0, g:4.6, l:0.3},
    {name:'Poivron vert', cal:21.0, p:0.9, g:2.9, l:0.2},
    {name:'Poivron jaune', cal:30.0, p:1.0, g:5.0, l:0.2},
    {name:'Piment', cal:40.0, p:2.0, g:9.0, l:0.4},
    {name:'Potimarron', cal:34.0, p:1.5, g:5.6, l:0.3},
    {name:'Potiron', cal:26.0, p:1.0, g:4.9, l:0.1},
    {name:'Radis', cal:16.0, p:0.7, g:2.0, l:0.1},
    {name:'Roquette', cal:25.0, p:2.6, g:2.1, l:0.7},
    {name:'Salade verte', cal:15.0, p:1.3, g:1.5, l:0.2},
    {name:'Mesclun', cal:17.0, p:1.5, g:1.5, l:0.3},
    {name:"Pousses d'epinards", cal:23.0, p:2.7, g:1.4, l:0.4},
    {name:'Cresson', cal:21.0, p:2.6, g:1.3, l:0.3},
    {name:'Pourpier', cal:20.0, p:2.0, g:3.0, l:0.4},
    {name:'Tomate', cal:18.0, p:0.9, g:2.6, l:0.2},
    {name:'Tomates cerises', cal:23.0, p:1.1, g:3.5, l:0.2},
    {name:"Tomate sechee a l'huile", cal:230.0, p:5.0, g:12.0, l:18.0},
    {name:'Topinambour', cal:73.0, p:2.0, g:14.0, l:0.1},
    {name:'Coeur de palmier', cal:36.0, p:2.7, g:3.9, l:0.6},
    {name:'Olives vertes', cal:145.0, p:1.0, g:4.0, l:15.0},
    {name:'Olives noires', cal:160.0, p:1.5, g:4.0, l:15.0},
    {name:'Persil', cal:36.0, p:3.0, g:6.0, l:0.8},
    {name:'Coriandre', cal:23.0, p:2.0, g:3.7, l:0.5},
    {name:'Basilic', cal:23.0, p:3.2, g:2.7, l:0.6},
    {name:'Ciboulette', cal:30.0, p:3.3, g:4.0, l:0.7},
    {name:'Menthe', cal:44.0, p:3.8, g:8.0, l:0.7},
    {name:'Wakame', cal:45.0, p:3.0, g:9.0, l:0.6},
    {name:'Betterave crue', cal:43.0, p:1.6, g:8.8, l:0.2},
    {name:'Radis noir', cal:20.0, p:1.0, g:4.0, l:0.1},
    {name:'Daikon', cal:18.0, p:0.6, g:4.0, l:0.1},
    {name:'Crosne', cal:75.0, p:2.0, g:15.0, l:0.2},
    {name:'Bok choy', cal:13.0, p:1.5, g:1.2, l:0.2},
    {name:'Gombo', cal:33.0, p:2.0, g:7.0, l:0.2},
    {name:'Pissenlit', cal:45.0, p:2.7, g:9.0, l:0.7},
    {name:'Ortie', cal:42.0, p:5.5, g:7.0, l:0.5},
    {name:'Fleur de courgette', cal:17.0, p:1.2, g:2.0, l:0.3},
    {name:'Champignon morille', cal:30.0, p:3.0, g:4.0, l:0.4},
    {name:'Champignon enoki', cal:37.0, p:2.7, g:8.0, l:0.3},
    {name:'Truffe', cal:90.0, p:6.0, g:10.0, l:0.5},
    {name:'Tomate verte', cal:23.0, p:1.2, g:5.0, l:0.2},
    {name:'Choucroute crue', cal:19.0, p:1.0, g:3.0, l:0.1},
    {name:'Choucroute cuite', cal:25.0, p:1.2, g:4.0, l:0.3},
    {name:'Cardon', cal:20.0, p:1.4, g:4.0, l:0.1},
    {name:'Chayotte', cal:19.0, p:0.8, g:4.5, l:0.1},
  ],
  feculents: [
    {name:'Riz basmati cru', cal:351.0, p:8.0, g:78.0, l:0.8},
    {name:'Riz basmati cuit', cal:130.0, p:2.7, g:28.0, l:0.3},
    {name:'Riz complet cru', cal:350.0, p:8.0, g:74.0, l:2.5},
    {name:'Riz complet cuit', cal:123.0, p:2.9, g:25.0, l:1.0},
    {name:'Riz thai cru', cal:352.0, p:7.0, g:79.0, l:0.6},
    {name:'Riz thai cuit', cal:130.0, p:2.5, g:28.0, l:0.3},
    {name:'Riz rond cru', cal:356.0, p:7.0, g:80.0, l:0.5},
    {name:'Riz sushi cuit', cal:140.0, p:2.6, g:30.0, l:0.2},
    {name:'Riz jasmin cuit', cal:130.0, p:2.7, g:28.0, l:0.3},
    {name:'Riz noir cuit', cal:130.0, p:3.5, g:26.0, l:1.0},
    {name:'Pates blanches crues', cal:353.0, p:12.0, g:71.0, l:1.5},
    {name:'Pates blanches cuites', cal:158.0, p:5.8, g:30.0, l:0.9},
    {name:'Pates completes crues', cal:348.0, p:13.0, g:67.0, l:2.5},
    {name:'Pates completes cuites', cal:149.0, p:5.5, g:27.0, l:1.0},
    {name:'Pates semi-completes crues', cal:350.0, p:13.0, g:69.0, l:2.0},
    {name:'Spaghetti crus', cal:353.0, p:12.0, g:71.0, l:1.5},
    {name:'Spaghetti cuits', cal:158.0, p:5.8, g:30.0, l:0.9},
    {name:'Tagliatelles crues', cal:356.0, p:12.0, g:71.0, l:2.0},
    {name:'Tagliatelles cuites', cal:160.0, p:6.0, g:30.0, l:1.0},
    {name:'Pates sans gluten cuites', cal:150.0, p:3.0, g:32.0, l:0.8},
    {name:'Lasagnes (plaque cuite)', cal:160.0, p:5.5, g:30.0, l:1.5},
    {name:'Gnocchi', cal:160.0, p:3.5, g:32.0, l:1.5},
    {name:'Nouilles chinoises cuites', cal:138.0, p:4.5, g:25.0, l:2.0},
    {name:'Nouilles de riz cuites', cal:110.0, p:1.8, g:25.0, l:0.2},
    {name:'Nouilles soba cuites', cal:99.0, p:5.0, g:21.0, l:0.1},
    {name:'Raviolis (boite)', cal:90.0, p:3.5, g:13.0, l:2.5},
    {name:'Semoule crue', cal:360.0, p:12.0, g:73.0, l:1.5},
    {name:'Semoule cuite', cal:112.0, p:3.8, g:23.0, l:0.2},
    {name:'Couscous cuit', cal:112.0, p:3.8, g:23.0, l:0.2},
    {name:'Boulgour cru', cal:342.0, p:12.0, g:69.0, l:1.3},
    {name:'Boulgour cuit', cal:83.0, p:3.1, g:18.0, l:0.2},
    {name:'Quinoa cru', cal:368.0, p:14.0, g:64.0, l:6.0},
    {name:'Quinoa cuit', cal:120.0, p:4.4, g:21.0, l:1.9},
    {name:'Sarrasin cru', cal:343.0, p:13.0, g:71.0, l:3.5},
    {name:'Sarrasin cuit', cal:110.0, p:3.4, g:21.0, l:0.6},
    {name:'Ebly cru', cal:341.0, p:11.0, g:69.0, l:2.0},
    {name:'Ebly cuit', cal:125.0, p:4.5, g:25.0, l:0.8},
    {name:'Orge perle cru', cal:352.0, p:10.0, g:73.0, l:1.5},
    {name:'Orge perle cuit', cal:123.0, p:2.3, g:28.0, l:0.4},
    {name:'Millet cuit', cal:120.0, p:3.5, g:23.0, l:1.0},
    {name:'Epeautre cuit', cal:130.0, p:5.0, g:25.0, l:1.0},
    {name:'Polenta crue', cal:359.0, p:8.0, g:79.0, l:1.5},
    {name:'Polenta cuite', cal:70.0, p:1.7, g:15.0, l:0.3},
    {name:"Flocons d'avoine", cal:372.0, p:13.0, g:60.0, l:7.0},
    {name:"Son d'avoine", cal:246.0, p:17.0, g:23.0, l:7.0},
    {name:'Muesli nature', cal:370.0, p:11.0, g:63.0, l:7.0},
    {name:'Granola nature', cal:450.0, p:10.0, g:60.0, l:15.0},
    {name:'Corn flakes', cal:380.0, p:7.0, g:84.0, l:0.9},
    {name:'Cereales chocolat', cal:385.0, p:6.0, g:78.0, l:5.0},
    {name:'Petales de ble complet', cal:350.0, p:9.0, g:72.0, l:2.0},
    {name:'Riz souffle', cal:385.0, p:6.0, g:87.0, l:1.0},
    {name:'Pop-corn nature', cal:387.0, p:12.0, g:78.0, l:4.0},
    {name:'Pommes de terre', cal:80.0, p:2.0, g:17.0, l:0.1},
    {name:'Pommes de terre vapeur', cal:80.0, p:2.0, g:17.0, l:0.1},
    {name:'Pommes de terre au four', cal:93.0, p:2.5, g:21.0, l:0.1},
    {name:'Pomme de terre grenaille', cal:82.0, p:2.0, g:18.0, l:0.1},
    {name:'Puree de pommes de terre en flocons', cal:360.0, p:8.0, g:78.0, l:0.5},
    {name:'Patate douce', cal:86.0, p:1.6, g:20.0, l:0.1},
    {name:'Patate douce cuite', cal:90.0, p:1.6, g:21.0, l:0.1},
    {name:'Igname cuite', cal:116.0, p:1.5, g:28.0, l:0.1},
    {name:'Manioc cuit', cal:160.0, p:1.4, g:38.0, l:0.3},
    {name:'Plantain cuit', cal:122.0, p:1.0, g:32.0, l:0.4},
    {name:'Chataigne cuite', cal:180.0, p:3.0, g:36.0, l:1.5},
    {name:'Mais doux egoutte', cal:96.0, p:3.4, g:16.0, l:1.5},
    {name:'Pain blanc', cal:265.0, p:8.0, g:55.0, l:1.5},
    {name:'Pain complet', cal:247.0, p:9.0, g:43.0, l:3.0},
    {name:'Pain aux cereales', cal:255.0, p:9.0, g:45.0, l:4.0},
    {name:'Pain de mie blanc', cal:275.0, p:8.0, g:49.0, l:4.0},
    {name:'Pain de mie complet', cal:255.0, p:10.0, g:42.0, l:4.0},
    {name:'Pain de seigle', cal:250.0, p:8.0, g:48.0, l:2.0},
    {name:'Baguette', cal:278.0, p:8.0, g:58.0, l:1.0},
    {name:'Pain pita', cal:275.0, p:9.0, g:55.0, l:1.5},
    {name:'Pain naan', cal:310.0, p:8.0, g:50.0, l:8.0},
    {name:'Pain burger', cal:280.0, p:9.0, g:48.0, l:5.0},
    {name:'Pain au lait', cal:350.0, p:8.0, g:55.0, l:11.0},
    {name:'Pain suedois', cal:290.0, p:9.0, g:55.0, l:4.0},
    {name:'Biscotte', cal:390.0, p:11.0, g:72.0, l:6.0},
    {name:'Pain azyme', cal:380.0, p:11.0, g:77.0, l:2.0},
    {name:'Wrap ble', cal:320.0, p:9.0, g:54.0, l:7.0},
    {name:'Tortilla ble', cal:315.0, p:8.0, g:52.0, l:7.0},
    {name:'Tortilla mais', cal:220.0, p:6.0, g:44.0, l:3.0},
    {name:'Galette sarrasin', cal:210.0, p:6.0, g:40.0, l:1.5},
    {name:'Galette de riz', cal:385.0, p:8.0, g:81.0, l:3.0},
    {name:'Galette de mais', cal:380.0, p:7.0, g:82.0, l:3.0},
    {name:'Cracker', cal:430.0, p:9.0, g:65.0, l:15.0},
    {name:'Crackotte', cal:385.0, p:10.0, g:75.0, l:4.0},
    {name:'Chapelure', cal:350.0, p:12.0, g:72.0, l:2.0},
    {name:'Lentilles vertes cuites', cal:116.0, p:9.0, g:20.0, l:0.4},
    {name:'Lentilles corail crues', cal:340.0, p:25.0, g:52.0, l:1.5},
    {name:'Lentilles corail cuites', cal:115.0, p:9.0, g:20.0, l:0.4},
    {name:'Pois chiches cuits', cal:164.0, p:9.0, g:27.0, l:3.0},
    {name:'Pois casses cuits', cal:118.0, p:8.0, g:20.0, l:0.4},
    {name:'Haricots rouges cuits', cal:127.0, p:9.0, g:22.0, l:0.5},
    {name:'Haricots blancs cuits', cal:114.0, p:8.0, g:20.0, l:0.6},
    {name:'Haricots noirs cuits', cal:130.0, p:9.0, g:24.0, l:0.5},
    {name:'Flageolets cuits', cal:95.0, p:7.0, g:16.0, l:0.5},
    {name:'Feves cuites', cal:110.0, p:8.0, g:16.0, l:0.6},
    {name:'Soja jaune cuit', cal:145.0, p:13.0, g:9.0, l:7.0},
    {name:'Pois chiches grilles', cal:364.0, p:19.0, g:61.0, l:6.0},
    {name:'Farine de ble', cal:348.0, p:10.0, g:72.0, l:1.0},
    {name:"Farine d'avoine", cal:389.0, p:15.0, g:63.0, l:7.0},
    {name:'Farine de riz', cal:366.0, p:6.0, g:80.0, l:1.0},
    {name:'Farine de sarrasin', cal:340.0, p:13.0, g:71.0, l:3.0},
    {name:'Farine de mais (Maizena)', cal:350.0, p:0.5, g:85.0, l:0.5},
    {name:'Farine de chataigne', cal:365.0, p:6.0, g:76.0, l:4.0},
    {name:'Farine de coco', cal:400.0, p:20.0, g:22.0, l:15.0},
    {name:'Pate a pizza', cal:270.0, p:8.0, g:52.0, l:3.0},
    {name:'Pate feuilletee', cal:380.0, p:6.0, g:38.0, l:23.0},
    {name:'Pate brisee', cal:380.0, p:7.0, g:40.0, l:22.0},
    {name:'Riz rouge cuit', cal:130.0, p:3.0, g:27.0, l:0.5},
    {name:'Riz pilaf', cal:150.0, p:3.0, g:30.0, l:2.0},
    {name:'Risotto', cal:160.0, p:4.0, g:28.0, l:4.0},
    {name:'Pates fraiches cuites', cal:130.0, p:5.0, g:25.0, l:1.5},
    {name:'Vermicelle de soja cuit', cal:80.0, p:0.1, g:19.0, l:0.0},
    {name:'Quenelle', cal:180.0, p:8.0, g:15.0, l:10.0},
    {name:'Spatzle cuits', cal:160.0, p:6.0, g:28.0, l:3.0},
    {name:'Freekeh cuit', cal:120.0, p:4.5, g:24.0, l:1.0},
    {name:'Amarante cuite', cal:100.0, p:4.0, g:19.0, l:1.5},
    {name:'Teff cuit', cal:100.0, p:4.0, g:20.0, l:0.7},
    {name:'Fonio cuit', cal:110.0, p:2.0, g:24.0, l:0.5},
    {name:'Petit epeautre cuit', cal:130.0, p:5.0, g:24.0, l:1.0},
    {name:'Pain complet aux graines', cal:260.0, p:10.0, g:40.0, l:6.0},
    {name:'Pain brioche', cal:320.0, p:8.0, g:50.0, l:10.0},
    {name:'Pain sans gluten', cal:250.0, p:4.0, g:45.0, l:6.0},
    {name:'Pain viennois', cal:290.0, p:9.0, g:52.0, l:6.0},
    {name:'Bagel', cal:270.0, p:10.0, g:52.0, l:2.0},
    {name:'Muffin anglais', cal:230.0, p:8.0, g:45.0, l:2.0},
    {name:'Gressins', cal:410.0, p:12.0, g:72.0, l:8.0},
    {name:'Cornilles cuites', cal:116.0, p:8.0, g:21.0, l:0.5},
    {name:'Azukis cuits', cal:128.0, p:8.0, g:25.0, l:0.2},
    {name:'Lupin (graines)', cal:120.0, p:16.0, g:10.0, l:3.0},
    {name:'Pois chiches en conserve', cal:139.0, p:7.0, g:22.0, l:2.5},
  ],
  fruits: [
    {name:'Abricot', cal:47.0, p:1.0, g:9.0, l:0.4},
    {name:'Abricot sec', cal:241.0, p:3.4, g:53.0, l:0.5},
    {name:'Ananas', cal:52.0, p:0.5, g:11.0, l:0.1},
    {name:'Ananas au sirop', cal:84.0, p:0.3, g:20.0, l:0.1},
    {name:'Ananas seche', cal:350.0, p:2.0, g:85.0, l:0.5},
    {name:'Avocat', cal:169.0, p:2.0, g:1.8, l:15.4},
    {name:'Banane', cal:90.0, p:1.1, g:20.0, l:0.2},
    {name:'Banane sechee', cal:346.0, p:3.9, g:80.0, l:1.8},
    {name:'Banane chips', cal:520.0, p:2.0, g:58.0, l:30.0},
    {name:'Cassis', cal:63.0, p:1.4, g:9.0, l:0.4},
    {name:'Cerise', cal:68.0, p:1.3, g:14.0, l:0.3},
    {name:'Citron', cal:29.0, p:1.1, g:3.0, l:0.3},
    {name:'Citron vert', cal:30.0, p:0.7, g:4.0, l:0.2},
    {name:'Clementine', cal:47.0, p:0.8, g:9.0, l:0.2},
    {name:'Coco fraiche', cal:365.0, p:3.5, g:7.0, l:33.0},
    {name:'Coing', cal:38.0, p:0.4, g:9.0, l:0.1},
    {name:'Cranberries sechees', cal:325.0, p:0.4, g:82.0, l:1.0},
    {name:'Datte', cal:282.0, p:2.5, g:64.0, l:0.4},
    {name:'Datte Medjool', cal:280.0, p:2.0, g:75.0, l:0.2},
    {name:'Figue', cal:67.0, p:0.8, g:13.0, l:0.3},
    {name:'Figue sechee', cal:252.0, p:3.3, g:55.0, l:0.9},
    {name:'Fraise', cal:32.0, p:0.7, g:5.0, l:0.3},
    {name:'Framboise', cal:49.0, p:1.2, g:5.0, l:0.6},
    {name:'Fruit de la passion', cal:97.0, p:2.2, g:18.0, l:0.7},
    {name:'Fruit du dragon', cal:50.0, p:1.0, g:11.0, l:0.4},
    {name:'Goyave', cal:68.0, p:2.6, g:9.0, l:1.0},
    {name:'Grenade', cal:74.0, p:1.5, g:14.0, l:1.2},
    {name:'Groseille', cal:56.0, p:1.1, g:9.0, l:0.2},
    {name:'Kaki', cal:68.0, p:0.6, g:14.0, l:0.2},
    {name:'Kiwi', cal:61.0, p:1.1, g:11.0, l:0.5},
    {name:'Kumquat', cal:71.0, p:1.9, g:16.0, l:0.9},
    {name:'Litchi', cal:66.0, p:0.8, g:15.0, l:0.4},
    {name:'Mandarine', cal:50.0, p:0.8, g:10.0, l:0.3},
    {name:'Mangue', cal:60.0, p:0.8, g:13.0, l:0.4},
    {name:'Mangue sechee', cal:320.0, p:2.0, g:78.0, l:0.5},
    {name:'Melon', cal:34.0, p:0.8, g:7.0, l:0.2},
    {name:'Mure', cal:47.0, p:1.4, g:6.0, l:0.5},
    {name:'Myrtille', cal:57.0, p:0.7, g:12.0, l:0.3},
    {name:'Nectarine', cal:44.0, p:1.0, g:8.0, l:0.3},
    {name:'Nefle', cal:47.0, p:0.4, g:11.0, l:0.2},
    {name:'Noix de coco rapee', cal:660.0, p:7.0, g:24.0, l:64.0},
    {name:'Orange', cal:47.0, p:0.9, g:9.0, l:0.1},
    {name:'Papaye', cal:43.0, p:0.5, g:8.0, l:0.3},
    {name:'Pasteque', cal:30.0, p:0.6, g:6.0, l:0.2},
    {name:'Peche', cal:46.0, p:0.9, g:9.0, l:0.2},
    {name:'Peche au sirop', cal:75.0, p:0.5, g:18.0, l:0.1},
    {name:'Physalis', cal:53.0, p:1.9, g:11.0, l:0.7},
    {name:'Poire', cal:57.0, p:0.4, g:12.0, l:0.1},
    {name:'Pomme', cal:52.0, p:0.3, g:11.0, l:0.2},
    {name:'Pomme compote sans sucre', cal:68.0, p:0.2, g:15.0, l:0.1},
    {name:'Pomme cuite', cal:85.0, p:0.3, g:19.0, l:0.2},
    {name:'Pomme sechee', cal:243.0, p:2.0, g:57.0, l:0.3},
    {name:'Pomelo', cal:42.0, p:0.8, g:7.0, l:0.1},
    {name:'Prune', cal:46.0, p:0.7, g:10.0, l:0.3},
    {name:'Pruneau', cal:229.0, p:2.2, g:52.0, l:0.4},
    {name:'Raisin', cal:69.0, p:0.6, g:15.0, l:0.2},
    {name:'Raisin sec', cal:299.0, p:3.0, g:65.0, l:0.5},
    {name:'Rhubarbe', cal:21.0, p:0.9, g:2.0, l:0.2},
    {name:'Salade de fruits (conserve)', cal:70.0, p:0.5, g:17.0, l:0.1},
    {name:'Eau de coco', cal:20.0, p:0.7, g:4.0, l:0.2},
    {name:'Carambole', cal:31.0, p:1.0, g:7.0, l:0.3},
    {name:'Ramboutan', cal:75.0, p:0.9, g:18.0, l:0.2},
    {name:'Longane', cal:60.0, p:1.0, g:15.0, l:0.1},
    {name:'Durian', cal:147.0, p:1.5, g:27.0, l:5.0},
    {name:'Jacquier', cal:95.0, p:1.7, g:23.0, l:0.6},
    {name:'Tamarillo', cal:31.0, p:2.0, g:7.0, l:0.4},
    {name:'Mangoustan', cal:73.0, p:0.4, g:18.0, l:0.6},
    {name:'Corossol', cal:66.0, p:1.0, g:17.0, l:0.3},
    {name:'Sapotille', cal:83.0, p:0.4, g:20.0, l:1.0},
    {name:'Bergamote', cal:37.0, p:0.8, g:9.0, l:0.2},
    {name:'Airelle', cal:46.0, p:0.4, g:11.0, l:0.1},
    {name:'Argousier', cal:82.0, p:1.5, g:8.0, l:3.0},
    {name:'Sureau', cal:73.0, p:0.7, g:18.0, l:0.5},
    {name:'Groseille a maquereau', cal:44.0, p:0.9, g:10.0, l:0.6},
    {name:'Melange de fruits secs', cal:350.0, p:10.0, g:40.0, l:18.0},
    {name:'Myrtille sechee', cal:320.0, p:2.0, g:78.0, l:1.0},
    {name:'Cranberry fraiche', cal:46.0, p:0.4, g:11.0, l:0.1},
  ],
  matieres_grasses: [
    {name:"Huile d'olive", cal:900.0, p:0.0, g:0.0, l:100.0},
    {name:'Huile de colza', cal:900.0, p:0.0, g:0.0, l:100.0},
    {name:'Huile de tournesol', cal:900.0, p:0.0, g:0.0, l:100.0},
    {name:'Huile de coco', cal:900.0, p:0.0, g:0.0, l:100.0},
    {name:'Huile de noix', cal:900.0, p:0.0, g:0.0, l:100.0},
    {name:'Huile de lin', cal:900.0, p:0.0, g:0.0, l:100.0},
    {name:'Huile de sesame', cal:900.0, p:0.0, g:0.0, l:100.0},
    {name:"Huile d'arachide", cal:900.0, p:0.0, g:0.0, l:100.0},
    {name:'Huile de pepins de raisin', cal:900.0, p:0.0, g:0.0, l:100.0},
    {name:'Beurre', cal:745.0, p:0.7, g:0.7, l:82.0},
    {name:'Beurre allege 41%', cal:371.0, p:0.5, g:1.0, l:41.0},
    {name:'Beurre clarifie (ghee)', cal:900.0, p:0.0, g:0.0, l:100.0},
    {name:'Margarine', cal:720.0, p:0.2, g:0.5, l:80.0},
    {name:'Margarine allegee', cal:360.0, p:0.2, g:0.5, l:40.0},
    {name:'Saindoux', cal:900.0, p:0.0, g:0.0, l:100.0},
    {name:'Creme fraiche epaisse 30%', cal:290.0, p:2.5, g:3.0, l:30.0},
    {name:'Creme fraiche 15%', cal:160.0, p:3.0, g:4.0, l:15.0},
    {name:'Creme liquide entiere 30%', cal:290.0, p:2.4, g:3.0, l:30.0},
    {name:'Creme liquide legere 12%', cal:130.0, p:3.0, g:4.0, l:12.0},
    {name:'Creme de soja', cal:195.0, p:3.0, g:3.0, l:19.0},
    {name:'Beurre de coco', cal:660.0, p:7.0, g:24.0, l:64.0},
  ],
  oleagineux: [
    {name:'Amandes', cal:600.0, p:21.0, g:7.0, l:53.0},
    {name:'Amandes effilees', cal:620.0, p:21.0, g:7.0, l:55.0},
    {name:"Poudre d'amande", cal:620.0, p:22.0, g:8.0, l:54.0},
    {name:'Noisettes', cal:628.0, p:15.0, g:7.0, l:61.0},
    {name:'Noix (cerneaux)', cal:654.0, p:15.0, g:11.0, l:65.0},
    {name:'Noix de cajou', cal:553.0, p:18.0, g:30.0, l:44.0},
    {name:'Pistaches', cal:562.0, p:20.0, g:28.0, l:45.0},
    {name:'Noix de pecan', cal:690.0, p:9.0, g:14.0, l:72.0},
    {name:'Noix de macadamia', cal:718.0, p:8.0, g:14.0, l:76.0},
    {name:'Noix du Bresil', cal:656.0, p:14.0, g:12.0, l:66.0},
    {name:'Cacahuetes', cal:567.0, p:26.0, g:16.0, l:49.0},
    {name:'Cacahuetes grillees salees', cal:600.0, p:25.0, g:15.0, l:52.0},
    {name:'Pignons de pin', cal:670.0, p:14.0, g:13.0, l:68.0},
    {name:'Melange apero (noix)', cal:580.0, p:20.0, g:20.0, l:48.0},
    {name:'Beurre de cacahuete', cal:588.0, p:25.0, g:20.0, l:50.0},
    {name:"Puree d'amande", cal:630.0, p:21.0, g:19.0, l:55.0},
    {name:'Puree de noisette', cal:650.0, p:15.0, g:12.0, l:62.0},
    {name:'Puree de cajou', cal:600.0, p:18.0, g:25.0, l:47.0},
    {name:'Tahini (puree de sesame)', cal:595.0, p:17.0, g:21.0, l:53.0},
    {name:'Graines de chia', cal:486.0, p:17.0, g:42.0, l:31.0},
    {name:'Graines de lin', cal:534.0, p:18.0, g:29.0, l:42.0},
    {name:'Graines de courge', cal:559.0, p:30.0, g:11.0, l:49.0},
    {name:'Graines de tournesol', cal:584.0, p:21.0, g:20.0, l:51.0},
    {name:'Graines de sesame', cal:573.0, p:18.0, g:23.0, l:50.0},
    {name:'Graines de chanvre', cal:553.0, p:32.0, g:9.0, l:49.0},
    {name:'Graines de pavot', cal:525.0, p:18.0, g:28.0, l:42.0},
  ],
  sucres: [
    {name:'Sucre blanc', cal:400.0, p:0.0, g:100.0, l:0.0},
    {name:'Sucre roux', cal:390.0, p:0.0, g:98.0, l:0.0},
    {name:'Sucre glace', cal:400.0, p:0.0, g:100.0, l:0.0},
    {name:'Sucre vanille', cal:400.0, p:0.0, g:98.0, l:0.0},
    {name:'Miel', cal:320.0, p:0.4, g:80.0, l:0.0},
    {name:"Sirop d'agave", cal:310.0, p:0.0, g:76.0, l:0.0},
    {name:"Sirop d'erable", cal:260.0, p:0.0, g:67.0, l:0.0},
    {name:'Confiture', cal:250.0, p:0.5, g:60.0, l:0.1},
    {name:'Confiture allegee', cal:170.0, p:0.5, g:40.0, l:0.1},
    {name:'Pate a tartiner (Nutella)', cal:540.0, p:6.0, g:57.0, l:31.0},
    {name:'Pate a tartiner allegee', cal:450.0, p:8.0, g:50.0, l:22.0},
    {name:'Pate a tartiner speculoos', cal:530.0, p:5.0, g:55.0, l:32.0},
    {name:'Chocolat noir 70%', cal:540.0, p:8.0, g:35.0, l:40.0},
    {name:'Chocolat noir 85%', cal:580.0, p:10.0, g:22.0, l:50.0},
    {name:'Chocolat au lait', cal:535.0, p:7.0, g:55.0, l:31.0},
    {name:'Chocolat blanc', cal:540.0, p:6.0, g:59.0, l:31.0},
    {name:'Cacao en poudre non sucre', cal:350.0, p:20.0, g:15.0, l:22.0},
    {name:'Cacao sucre (type Nesquik)', cal:380.0, p:5.0, g:80.0, l:3.0},
    {name:"Pate d'amande", cal:460.0, p:8.0, g:57.0, l:22.0},
    {name:'Praline', cal:560.0, p:8.0, g:45.0, l:38.0},
    {name:'Caramel', cal:380.0, p:2.0, g:85.0, l:3.0},
    {name:'Pate de fruits', cal:350.0, p:0.5, g:85.0, l:0.1},
    {name:'Bonbons gelifies', cal:340.0, p:6.0, g:78.0, l:0.0},
    {name:'Guimauve', cal:320.0, p:4.0, g:80.0, l:0.0},
    {name:'Nougat', cal:430.0, p:7.0, g:65.0, l:16.0},
    {name:'Halva', cal:540.0, p:12.0, g:50.0, l:32.0},
    {name:'Sirop (grenadine, menthe)', cal:260.0, p:0.0, g:65.0, l:0.0},
    {name:'Biscuit sec (petit-beurre)', cal:440.0, p:7.0, g:75.0, l:13.0},
    {name:'Sable', cal:480.0, p:6.0, g:65.0, l:22.0},
    {name:'Cookie', cal:480.0, p:5.0, g:65.0, l:22.0},
    {name:'Madeleine', cal:440.0, p:6.0, g:55.0, l:22.0},
    {name:'Quatre-quarts', cal:420.0, p:6.0, g:52.0, l:21.0},
    {name:'Brownie', cal:460.0, p:6.0, g:55.0, l:24.0},
    {name:'Muffin', cal:380.0, p:5.0, g:50.0, l:18.0},
    {name:'Croissant', cal:405.0, p:8.0, g:46.0, l:21.0},
    {name:'Pain au chocolat', cal:420.0, p:8.0, g:46.0, l:24.0},
    {name:'Chausson aux pommes', cal:320.0, p:4.0, g:40.0, l:16.0},
    {name:'Brioche', cal:350.0, p:8.0, g:52.0, l:12.0},
    {name:"Pain d'epices", cal:350.0, p:5.0, g:75.0, l:3.0},
    {name:'Gaufre', cal:430.0, p:7.0, g:50.0, l:22.0},
    {name:'Crepe nature', cal:200.0, p:6.0, g:30.0, l:6.0},
    {name:'Pancake', cal:230.0, p:6.0, g:35.0, l:7.0},
    {name:'Beignet', cal:360.0, p:6.0, g:45.0, l:18.0},
    {name:'Barre cerealiere', cal:420.0, p:6.0, g:70.0, l:13.0},
    {name:'Barre chocolatee (type Mars)', cal:450.0, p:4.0, g:70.0, l:17.0},
    {name:'Cake aux fruits', cal:360.0, p:5.0, g:55.0, l:14.0},
    {name:'Tarte aux pommes', cal:240.0, p:3.0, g:35.0, l:10.0},
    {name:'Eclair', cal:250.0, p:5.0, g:30.0, l:12.0},
    {name:'Macaron', cal:400.0, p:6.0, g:65.0, l:14.0},
    {name:'Glace vanille', cal:200.0, p:3.5, g:24.0, l:10.0},
    {name:'Sorbet', cal:130.0, p:0.5, g:32.0, l:0.0},
    {name:'Creme glacee chocolat', cal:220.0, p:4.0, g:26.0, l:11.0},
    {name:'Gelee de fruits', cal:250.0, p:0.3, g:62.0, l:0.0},
    {name:"Marmelade d'orange", cal:250.0, p:0.5, g:60.0, l:0.1},
    {name:'Creme de marrons', cal:280.0, p:1.5, g:68.0, l:0.5},
    {name:'Sucre de coco', cal:380.0, p:1.0, g:93.0, l:0.0},
    {name:'Melasse', cal:290.0, p:0.0, g:75.0, l:0.0},
    {name:'Sirop de glucose', cal:320.0, p:0.0, g:80.0, l:0.0},
    {name:'Erythritol', cal:20.0, p:0.0, g:5.0, l:0.0},
    {name:'Xylitol', cal:240.0, p:0.0, g:100.0, l:0.0},
    {name:'Stevia (poudre)', cal:0.0, p:0.0, g:0.0, l:0.0},
    {name:'Chocolat noir 90%', cal:600.0, p:11.0, g:14.0, l:55.0},
    {name:'Chocolat fourre', cal:500.0, p:5.0, g:60.0, l:27.0},
    {name:'Speculoos (biscuit)', cal:480.0, p:6.0, g:70.0, l:19.0},
    {name:'Galette bretonne', cal:510.0, p:6.0, g:64.0, l:26.0},
    {name:'Financier', cal:450.0, p:7.0, g:48.0, l:26.0},
    {name:'Donut', cal:450.0, p:6.0, g:55.0, l:22.0},
    {name:'Churros', cal:380.0, p:5.0, g:45.0, l:20.0},
    {name:'Tiramisu', cal:240.0, p:5.0, g:25.0, l:13.0},
    {name:'Cheesecake', cal:320.0, p:6.0, g:30.0, l:19.0},
    {name:'Panna cotta', cal:220.0, p:4.0, g:22.0, l:13.0},
    {name:'Mille-feuille', cal:290.0, p:4.0, g:32.0, l:16.0},
    {name:'Tarte au citron', cal:280.0, p:4.0, g:38.0, l:12.0},
    {name:'Clafoutis', cal:160.0, p:4.0, g:22.0, l:6.0},
    {name:'Far breton', cal:180.0, p:5.0, g:30.0, l:4.0},
    {name:'Ile flottante', cal:130.0, p:4.0, g:20.0, l:3.0},
    {name:'Gaufre liegeoise', cal:420.0, p:7.0, g:50.0, l:21.0},
  ],
  snacks: [
    {name:'Chips', cal:540.0, p:6.0, g:50.0, l:35.0},
    {name:'Chips allegees', cal:460.0, p:6.0, g:60.0, l:22.0},
    {name:'Frites (four)', cal:180.0, p:3.0, g:28.0, l:6.0},
    {name:'Frites (friture)', cal:290.0, p:3.5, g:38.0, l:14.0},
    {name:'Pringles', cal:530.0, p:4.0, g:52.0, l:34.0},
    {name:'Tortilla chips (nachos)', cal:490.0, p:7.0, g:63.0, l:24.0},
    {name:'Crackers sales', cal:430.0, p:9.0, g:65.0, l:15.0},
    {name:'Bretzel', cal:380.0, p:10.0, g:80.0, l:3.0},
    {name:'Quiche lorraine', cal:280.0, p:9.0, g:22.0, l:17.0},
    {name:'Pizza margherita', cal:240.0, p:10.0, g:30.0, l:9.0},
    {name:'Croque-monsieur', cal:290.0, p:14.0, g:25.0, l:15.0},
    {name:'Nuggets', cal:250.0, p:14.0, g:15.0, l:15.0},
    {name:'Samoussa', cal:280.0, p:7.0, g:28.0, l:15.0},
    {name:'Nem', cal:200.0, p:8.0, g:22.0, l:9.0},
    {name:'Beignet de crevette', cal:240.0, p:9.0, g:25.0, l:11.0},
    {name:'Sushi (piece)', cal:150.0, p:4.0, g:28.0, l:2.0},
    {name:'Lasagnes bolognaise (plat)', cal:130.0, p:6.0, g:12.0, l:6.0},
    {name:'Hachis parmentier', cal:110.0, p:6.0, g:12.0, l:4.0},
    {name:'Couscous royal', cal:150.0, p:8.0, g:18.0, l:5.0},
    {name:'Paella', cal:130.0, p:7.0, g:16.0, l:4.0},
    {name:'Chili con carne', cal:110.0, p:8.0, g:10.0, l:4.0},
    {name:'Boeuf bourguignon', cal:130.0, p:12.0, g:5.0, l:7.0},
    {name:'Blanquette de veau', cal:120.0, p:10.0, g:5.0, l:6.0},
    {name:'Gratin dauphinois', cal:150.0, p:3.0, g:15.0, l:9.0},
    {name:'Pates carbonara', cal:180.0, p:7.0, g:20.0, l:8.0},
    {name:'Riz cantonais', cal:150.0, p:5.0, g:22.0, l:4.0},
    {name:'Soupe de legumes', cal:35.0, p:1.0, g:6.0, l:0.8},
    {name:'Veloute', cal:50.0, p:1.5, g:7.0, l:2.0},
    {name:'Ratatouille', cal:70.0, p:1.5, g:7.0, l:4.0},
    {name:'Taboule', cal:130.0, p:3.0, g:22.0, l:3.0},
    {name:'Salade composee', cal:120.0, p:5.0, g:8.0, l:8.0},
    {name:'Hamburger', cal:250.0, p:12.0, g:22.0, l:12.0},
    {name:'Cheeseburger', cal:280.0, p:14.0, g:22.0, l:15.0},
    {name:'Hot-dog', cal:250.0, p:9.0, g:22.0, l:14.0},
    {name:'Kebab (assiette)', cal:170.0, p:12.0, g:15.0, l:8.0},
    {name:'Tacos (francais)', cal:230.0, p:9.0, g:25.0, l:11.0},
    {name:'Panini', cal:260.0, p:11.0, g:30.0, l:11.0},
    {name:'Sandwich jambon-beurre', cal:250.0, p:9.0, g:30.0, l:10.0},
    {name:'Club sandwich', cal:230.0, p:10.0, g:22.0, l:12.0},
    {name:'Wrap poulet', cal:200.0, p:10.0, g:22.0, l:8.0},
    {name:'Bo bun', cal:150.0, p:7.0, g:20.0, l:4.0},
    {name:'Pad thai', cal:170.0, p:7.0, g:22.0, l:6.0},
    {name:'Ramen (bol)', cal:90.0, p:5.0, g:12.0, l:3.0},
    {name:'Curry de poulet', cal:140.0, p:11.0, g:8.0, l:7.0},
    {name:'Tajine', cal:110.0, p:8.0, g:10.0, l:4.0},
    {name:'Gratin de pates', cal:160.0, p:7.0, g:18.0, l:7.0},
    {name:'Frittata', cal:150.0, p:11.0, g:3.0, l:11.0},
    {name:'Oeufs cocotte', cal:160.0, p:10.0, g:2.0, l:13.0},
    {name:'Croque-madame', cal:300.0, p:15.0, g:24.0, l:17.0},
  ],
  condiments: [
    {name:'Moutarde', cal:150.0, p:6.0, g:4.0, l:10.0},
    {name:"Moutarde a l'ancienne", cal:150.0, p:6.0, g:5.0, l:10.0},
    {name:'Ketchup', cal:110.0, p:1.2, g:25.0, l:0.1},
    {name:'Mayonnaise', cal:700.0, p:1.0, g:2.0, l:75.0},
    {name:'Mayonnaise allegee', cal:300.0, p:1.0, g:8.0, l:28.0},
    {name:'Sauce soja', cal:60.0, p:6.0, g:6.0, l:0.0},
    {name:'Sauce soja sucree', cal:150.0, p:4.0, g:30.0, l:0.0},
    {name:'Nuoc-mam', cal:50.0, p:8.0, g:4.0, l:0.0},
    {name:'Sauce tomate (basique)', cal:35.0, p:1.5, g:6.0, l:0.5},
    {name:'Sauce bolognaise', cal:90.0, p:5.0, g:8.0, l:4.0},
    {name:'Coulis de tomate', cal:30.0, p:1.5, g:5.0, l:0.3},
    {name:'Concentre de tomate', cal:80.0, p:4.0, g:14.0, l:0.5},
    {name:'Pesto', cal:450.0, p:5.0, g:6.0, l:45.0},
    {name:'Sauce barbecue', cal:160.0, p:1.0, g:35.0, l:0.5},
    {name:'Sauce curry', cal:120.0, p:2.0, g:12.0, l:7.0},
    {name:'Sauce aigre-douce', cal:130.0, p:0.5, g:30.0, l:0.2},
    {name:'Vinaigrette', cal:450.0, p:0.5, g:5.0, l:47.0},
    {name:'Vinaigre', cal:20.0, p:0.3, g:0.6, l:0.0},
    {name:'Vinaigre balsamique', cal:90.0, p:0.5, g:19.0, l:0.0},
    {name:'Creme de balsamique', cal:200.0, p:0.5, g:48.0, l:0.0},
    {name:'Jus de citron', cal:25.0, p:0.4, g:6.0, l:0.1},
    {name:'Poivre', cal:250.0, p:10.0, g:64.0, l:3.0},
    {name:'Bouillon cube (prepare)', cal:5.0, p:0.3, g:0.5, l:0.2},
    {name:'Fond de veau', cal:250.0, p:12.0, g:30.0, l:8.0},
    {name:'Tabasco', cal:12.0, p:0.5, g:1.0, l:0.5},
    {name:'Sauce piquante', cal:30.0, p:1.0, g:6.0, l:0.3},
    {name:'Harissa', cal:90.0, p:3.0, g:9.0, l:4.0},
    {name:'Houmous', cal:230.0, p:8.0, g:14.0, l:16.0},
    {name:'Tzatziki', cal:100.0, p:3.0, g:4.0, l:8.0},
    {name:'Guacamole', cal:160.0, p:2.0, g:4.0, l:15.0},
    {name:'Tapenade', cal:250.0, p:2.0, g:3.0, l:25.0},
    {name:'Capres', cal:25.0, p:2.4, g:5.0, l:0.6},
    {name:'Wasabi', cal:290.0, p:7.0, g:40.0, l:10.0},
    {name:'Gingembre marine', cal:50.0, p:0.5, g:12.0, l:0.1},
    {name:'Levure de biere', cal:350.0, p:45.0, g:20.0, l:6.0},
    {name:'Levure maltee', cal:360.0, p:50.0, g:20.0, l:5.0},
    {name:'Gomasio', cal:580.0, p:18.0, g:22.0, l:49.0},
    {name:'Sel', cal:0.0, p:0.0, g:0.0, l:0.0},
    {name:'Sauce yaourt', cal:80.0, p:3.0, g:5.0, l:5.0},
    {name:'Sauce blanche (kebab)', cal:350.0, p:2.0, g:8.0, l:35.0},
    {name:'Sauce samourai', cal:250.0, p:1.5, g:12.0, l:22.0},
    {name:'Sauce teriyaki', cal:90.0, p:3.0, g:18.0, l:0.5},
    {name:'Sauce huitre', cal:50.0, p:2.0, g:10.0, l:0.0},
    {name:'Sauce hoisin', cal:220.0, p:3.0, g:45.0, l:3.0},
    {name:'Sauce satay (cacahuete)', cal:350.0, p:12.0, g:20.0, l:25.0},
    {name:'Raita', cal:60.0, p:3.0, g:5.0, l:3.0},
    {name:'Chimichurri', cal:250.0, p:1.0, g:4.0, l:26.0},
    {name:'Sauce au poivre', cal:150.0, p:3.0, g:8.0, l:12.0},
    {name:'Sauce bearnaise', cal:350.0, p:2.0, g:3.0, l:37.0},
    {name:'Sauce hollandaise', cal:320.0, p:2.0, g:3.0, l:34.0},
    {name:'Beurre blanc', cal:350.0, p:1.0, g:2.0, l:38.0},
    {name:'Chutney', cal:180.0, p:0.5, g:44.0, l:0.2},
    {name:'Pesto rosso', cal:380.0, p:5.0, g:8.0, l:37.0},
    {name:'Sauce tartare', cal:500.0, p:1.0, g:4.0, l:52.0},
    {name:'Aioli', cal:650.0, p:2.0, g:3.0, l:68.0},
    {name:'Ketchup allege', cal:70.0, p:1.0, g:15.0, l:0.1},
    {name:'Curry en poudre', cal:325.0, p:13.0, g:55.0, l:14.0},
    {name:'Paprika', cal:280.0, p:14.0, g:54.0, l:13.0},
    {name:'Cumin', cal:375.0, p:18.0, g:44.0, l:22.0},
    {name:'Curcuma', cal:350.0, p:8.0, g:65.0, l:10.0},
    {name:'Herbes de Provence', cal:280.0, p:10.0, g:64.0, l:7.0},
    {name:'Cannelle', cal:260.0, p:4.0, g:81.0, l:3.0},
    {name:'Bouillon de legumes (prepare)', cal:4.0, p:0.2, g:0.6, l:0.1},
  ],
  boissons: [
    {name:'Eau', cal:0.0, p:0.0, g:0.0, l:0.0},
    {name:'Cafe noir', cal:2.0, p:0.1, g:0.0, l:0.0},
    {name:'The', cal:1.0, p:0.0, g:0.0, l:0.0},
    {name:"Jus d'orange", cal:45.0, p:0.7, g:10.0, l:0.1},
    {name:'Jus de pomme', cal:46.0, p:0.1, g:11.0, l:0.1},
    {name:'Jus de raisin', cal:67.0, p:0.3, g:16.0, l:0.1},
    {name:'Jus multifruits', cal:50.0, p:0.4, g:12.0, l:0.1},
    {name:'Jus de tomate', cal:18.0, p:0.8, g:3.0, l:0.1},
    {name:'Smoothie fruits', cal:55.0, p:0.8, g:12.0, l:0.3},
    {name:'Soda (cola)', cal:42.0, p:0.0, g:11.0, l:0.0},
    {name:'Soda light', cal:0.3, p:0.0, g:0.0, l:0.0},
    {name:'Limonade', cal:40.0, p:0.0, g:10.0, l:0.0},
    {name:'Sirop dilue', cal:40.0, p:0.0, g:10.0, l:0.0},
    {name:'Boisson energisante', cal:45.0, p:0.0, g:11.0, l:0.0},
    {name:'Boisson isotonique', cal:25.0, p:0.0, g:6.0, l:0.0},
    {name:'Kombucha', cal:30.0, p:0.0, g:7.0, l:0.0},
    {name:'Chocolat chaud', cal:90.0, p:3.5, g:12.0, l:3.0},
    {name:'Biere', cal:43.0, p:0.5, g:3.6, l:0.0},
    {name:'Biere sans alcool', cal:25.0, p:0.4, g:5.0, l:0.0},
    {name:'Vin rouge', cal:85.0, p:0.1, g:2.6, l:0.0},
    {name:'Vin blanc', cal:82.0, p:0.1, g:2.6, l:0.0},
    {name:'Champagne', cal:80.0, p:0.2, g:1.4, l:0.0},
    {name:'Whisky', cal:250.0, p:0.0, g:0.0, l:0.0},
    {name:'Vodka', cal:230.0, p:0.0, g:0.0, l:0.0},
    {name:'Rhum', cal:230.0, p:0.0, g:0.0, l:0.0},
    {name:'Pastis', cal:280.0, p:0.0, g:2.0, l:0.0},
    {name:'Cafe au lait', cal:40.0, p:2.0, g:4.0, l:1.5},
    {name:'Cappuccino', cal:55.0, p:3.0, g:5.0, l:2.5},
    {name:'Latte', cal:60.0, p:3.0, g:6.0, l:3.0},
    {name:'The glace', cal:30.0, p:0.0, g:7.5, l:0.0},
    {name:'Eau gazeuse', cal:0.0, p:0.0, g:0.0, l:0.0},
    {name:'Eau aromatisee', cal:15.0, p:0.0, g:3.5, l:0.0},
    {name:'Milkshake', cal:110.0, p:3.5, g:16.0, l:4.0},
    {name:'Bubble tea', cal:90.0, p:1.0, g:20.0, l:1.0},
    {name:'Jus de carotte', cal:40.0, p:1.0, g:9.0, l:0.2},
    {name:'Jus de betterave', cal:40.0, p:1.0, g:8.0, l:0.1},
    {name:'Jus vert (legumes)', cal:30.0, p:1.5, g:5.0, l:0.2},
    {name:"Jus d'ananas", cal:53.0, p:0.4, g:13.0, l:0.1},
    {name:'Jus de pamplemousse', cal:40.0, p:0.5, g:9.0, l:0.1},
    {name:'Jus de cranberry', cal:46.0, p:0.4, g:12.0, l:0.1},
    {name:'Nectar (abricot/peche)', cal:55.0, p:0.3, g:13.0, l:0.1},
    {name:'Lait de poule', cal:150.0, p:4.0, g:15.0, l:8.0},
    {name:'Cidre', cal:45.0, p:0.0, g:5.0, l:0.0},
    {name:'Vin rose', cal:80.0, p:0.1, g:2.5, l:0.0},
    {name:'Porto', cal:160.0, p:0.2, g:12.0, l:0.0},
    {name:'Gin', cal:260.0, p:0.0, g:0.0, l:0.0},
    {name:'Tequila', cal:230.0, p:0.0, g:0.0, l:0.0},
    {name:'Sangria', cal:110.0, p:0.2, g:12.0, l:0.0},
    {name:'Tonic', cal:35.0, p:0.0, g:9.0, l:0.0},
    {name:'Smoothie vert', cal:50.0, p:1.5, g:10.0, l:0.3},
  ],
};

const RECURRENTS = {
  proteines: ['Blanc de poulet','Escalope de poulet','Steak hache 5%','Oeuf entier','Thon au naturel egoutte','Saumon'],
  fromages: ['Séré maigre','Fromage blanc 0%','Cottage cheese','Carre Frais 0%','Skyr nature','Ricotta'],
  laitiers: ['Skyr nature','Yaourt grec 0%','Lait demi-ecreme','Fromage blanc 0%','Yaourt nature 0%'],
  legumes: ['Brocoli','Haricots verts','Courgette','Tomate','Epinards','Carotte'],
  feculents: ['Riz basmati cuit','Pates blanches cuites','Quinoa cuit','Patate douce cuite','Pommes de terre cuites','Boulgour cuit'],
  fruits: ['Banane','Fraise','Kiwi','Mangue','Framboise','Pomme'],
  matieres_grasses: ["Huile d'olive",'Beurre','Huile de coco','Avocat'],
  oleagineux: ['Amandes','Noix de cajou','Noisettes','Noix'],
  sucres: ['Miel','Chocolat noir 70%','Confiture allegee'],
  snacks: ['Barre proteinees','Galette de riz','Crackers'],
  condiments: ['Moutarde','Sauce soja','Ketchup'],
  boissons: ['Cafe noir','The vert','Eau'],
};

// Les profils et leurs plans sont chargés après authentification depuis Supabase.
// Rien de nominatif ou de médical n'est intégré au JavaScript public.
const PROFILES = [];
const MODES_BY_PROFILE = {};
const BASE_PROFILE = {};
const PLAN_BY_USER_ID = {};
const DEFAULT_MODE_BY_PROFILE = {};

const DEFAULT_ACCENT_THEME = {
  selectedBg: 'bg-violet-50',
  selectedBorder: 'border-violet-500',
  selectedText: 'text-violet-700',
  selectedIcon: 'text-violet-600',
  chip: 'bg-violet-100 text-violet-700',
};

const ACCENT_THEME_BY_PROFILE = {};

// USERS = chaque combo (profil, mode) est un user virtuel avec son propre plan et état.
// Les plans restent isolés par mode. Lors d'un changement en cours de journée, seules
// les macros déjà consommées sont reportées dans le nouveau mode (voir __modeCarryover).
function buildUsers() {
  const out = {};
  for (const profileId of PROFILES) {
    const base = BASE_PROFILE[profileId];
    for (const mode of MODES_BY_PROFILE[profileId]) {
      const userId = `${profileId}-${mode.id}`;
      out[userId] = {
        id: userId,
        profileId,
        modeId: mode.id,
        modeLabel: mode.label,
        modeEmoji: mode.emoji,
        modeDesc: mode.desc,
        name: base.name,
        avatar: base.avatar,
        accent: base.accent,
        accentGradient: base.accentGradient,
        accentRing: base.accentRing,
        profile: `${base.profile} Mode actif : ${mode.label} (${mode.desc}).`,
        plan: PLAN_BY_USER_ID[userId],
      };
    }
  }
  return out;
}

const USERS = buildUsers();
const DEFAULT_UID = Object.keys(USERS)[0]; // 1er profil/mode dispo (robuste quel que soit PROFILES)

function registerNutritionProfile(nutritionProfile) {
  if (!nutritionProfile?.profile_id || !nutritionProfile?.plan_modes_json) return;
  const profileId = nutritionProfile.profile_id;
  const modes = Object.values(nutritionProfile.plan_modes_json)
    .sort((a, b) => (Number(a.order) || 999) - (Number(b.order) || 999));
  if (!PROFILES.includes(profileId)) PROFILES.push(profileId);
  MODES_BY_PROFILE[profileId] = modes.map(mode => ({ id: mode.id, label: mode.label, emoji: mode.emoji, desc: mode.desc }));
  BASE_PROFILE[profileId] = {
    name: nutritionProfile.display_name,
    avatar: '🙂', accent: 'violet', accentGradient: 'from-violet-600 to-fuchsia-600', accentRing: '#8b5cf6',
    profile: 'Programme nutritionnel personnel. Respecter les contraintes indiquées dans le mode actif.',
  };
  DEFAULT_MODE_BY_PROFILE[profileId] = nutritionProfile.calibration_json?.defaultMode
    || modes.find(mode => mode.id === 'standard')?.id
    || modes[0]?.id;
  for (const mode of modes) {
    const uid = `${profileId}-${mode.id}`;
    USERS[uid] = {
      id: uid, profileId, modeId: mode.id, modeLabel: mode.label, modeEmoji: mode.emoji,
      modeDesc: mode.desc, name: nutritionProfile.display_name, avatar: '🙂', accent: 'violet',
      accentGradient: 'from-violet-600 to-fuchsia-600', accentRing: '#8b5cf6',
      profile: `${BASE_PROFILE[profileId].profile} Mode actif : ${mode.label} (${mode.desc}). ${mode.coachProfile || ''}`.trim(),
      plan: mode.plan || [],
    };
  }
}

// ===== UTILS =====

const today = () => localDateKey();
const deepClone = (obj) => JSON.parse(JSON.stringify(obj));
const logicalModeId = value => String(value || '').replace(/-(training|rest)$/i, '');

function extractJSON(text) {
  if (!text) return null;
  let cleaned = text
    .replace(/```(?:json|JSON)?\s*\n?/g, '')
    .replace(/```/g, '')
    .replace(/^[^\{<]*/, '')
    .trim();

  if (cleaned.includes('<function_calls>') || cleaned.includes('<invoke')) {
    try {
      const result = {};
      const paramRegex = /<parameter\s+name="([^"]+)">([\s\S]*?)<\/parameter>/g;
      let match;
      while ((match = paramRegex.exec(cleaned)) !== null) {
        const key = match[1];
        let value = match[2].trim();
        try { value = JSON.parse(value); } catch {}
        result[key] = value;
      }
      if (result.headline || result.observations || result.actions || result.summary) return result;
    } catch (e) { console.warn('[extractJSON] XML parse failed:', e); }
  }

  const unwrap = (obj) => {
    if (!obj || typeof obj !== 'object') return null;
    if (obj.headline !== undefined || obj.observations !== undefined || obj.actions !== undefined || obj.summary !== undefined) return obj;
    if (obj.input && typeof obj.input === 'object') return unwrap(obj.input);
    if (obj.tool && (obj.observations || obj.actions || obj.headline)) {
      const { tool, ...rest } = obj;
      return rest;
    }
    return null;
  };

  try {
    const direct = JSON.parse(cleaned);
    const unwrapped = unwrap(direct);
    if (unwrapped) return unwrapped;
  } catch (e) {}

  const candidates = [];
  for (let i = 0; i < cleaned.length; i++) {
    if (cleaned[i] !== '{') continue;
    let depth = 0, inString = false, escape = false;
    for (let j = i; j < cleaned.length; j++) {
      const c = cleaned[j];
      if (escape) { escape = false; continue; }
      if (c === '\\') { escape = true; continue; }
      if (c === '"') { inString = !inString; continue; }
      if (inString) continue;
      if (c === '{') depth++;
      else if (c === '}') { depth--; if (depth === 0) { candidates.push(cleaned.substring(i, j + 1)); break; } }
    }
  }
  candidates.sort((a, b) => b.length - a.length);

  for (const c of candidates) {
    try {
      const p = JSON.parse(c);
      const unwrapped = unwrap(p);
      if (unwrapped) return unwrapped;
    } catch {
      try {
        const fixed = c.replace(/([^\\])\n/g, '$1\\n').replace(/^\n/, '\\n');
        const p = JSON.parse(fixed);
        const unwrapped = unwrap(p);
        if (unwrapped) return unwrapped;
      } catch {}
    }
  }
  return null;
}

function stateHash(plan, status) {
  return plan.map(m => m.items.map(i => `${m.id}/${i.id}/${i.cal}/${i.p}/${status[`${m.id}-${i.id}`] || ''}`).join(';')).join('||');
}

function friendlyAiError(error) {
  if (error?.status === 401) return 'Ta session a expiré. Reconnecte-toi puis relance l’analyse.';
  if (error?.status === 429) return 'L’IA reçoit trop de demandes. Attends une minute puis réessaie.';
  if (error?.retryable || error?.status >= 500) {
    return 'L’IA n’a pas réussi à finaliser cette analyse malgré la récupération automatique. Réessaie dans quelques secondes.';
  }
  return 'L’analyse n’a pas pu être terminée. Réessaie dans quelques secondes.';
}

// ===== COMPOSANTS PRÉSENTATIONNELS =====

const BigRing = ({ label, current, target, color, unit = '' }) => {
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const safeTarget = target > 0 ? target : 1;
  const isOverflow = current > target;
  const pct = Math.min(100, (current / safeTarget) * 100);
  const offset = circumference - (pct / 100) * circumference;
  const displayColor = isOverflow ? '#dc2626' : color; // red-600 si dépassement
  return (
    <div className="flex flex-col items-center">
      <div className="relative w-[68px] h-[68px] sm:w-24 sm:h-24">
        <svg width="100%" height="100%" viewBox="0 0 96 96" className="-rotate-90">
          <circle cx="48" cy="48" r={radius} stroke={isOverflow ? '#fecaca' : '#e5e7eb'} strokeWidth="7" fill="none" />
          <circle cx="48" cy="48" r={radius} stroke={displayColor} strokeWidth="7" fill="none"
            strokeDasharray={circumference} strokeDashoffset={offset}
            strokeLinecap="round" className="transition-all duration-700 ease-out" />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <div className="text-base sm:text-2xl font-bold leading-none" style={{ color: displayColor }}>{current.toFixed(0)}</div>
          <div className="text-[9px] sm:text-[10px] text-slate-400 mt-0.5">/{target.toFixed(0)}{unit}</div>
        </div>
      </div>
      <div className={`text-[10px] font-bold mt-2 tracking-widest ${isOverflow ? 'text-red-600' : 'text-slate-500'}`}>{label}</div>
    </div>
  );
};

const RemainingDisplay = ({ value, unit, label, color }) => {
  const isCalories = unit === 'kcal';
  const isOverflow = value < 0;
  const absValue = Math.abs(value);
  const formatted = absValue === 0 ? '0' : (isCalories ? absValue.toFixed(0) : absValue.toFixed(1));
  return (
    <div className="text-center">
      <div className={`text-sm sm:text-lg font-bold ${isOverflow ? 'text-red-600' : color}`}>
        {isOverflow && '+'}{formatted} {unit}
      </div>
      <div className={`text-[9px] sm:text-xs mt-0.5 ${isOverflow ? 'text-red-500 font-semibold' : 'text-slate-500'}`}>
        {isOverflow ? 'en trop' : label}
      </div>
    </div>
  );
};

// Réacteur d'énergie : 3 anneaux lumineux concentriques (kcal, protéines,
// glucides) + légende avec les 4 macros, ce qui est mangé et ce qu'il reste.
const REACTOR_RINGS = [
  { key: 'cal', r: 76, w: 10, grad: ['#5cffc8', '#38d9ff'] },
  { key: 'p', r: 60, w: 8, grad: ['#a77bff', '#ff5c8a'] },
  { key: 'g', r: 46, w: 7, grad: ['#ffc561', '#ff8a5c'] },
];
const REACTOR_LEGEND = [
  { key: 'cal', label: 'Énergie', unit: '', color: '#5cffc8', bar: 'linear-gradient(90deg,#5cffc8,#38d9ff)' },
  { key: 'p', label: 'Protéines', unit: 'g', color: '#a77bff', bar: 'linear-gradient(90deg,#a77bff,#ff5c8a)' },
  { key: 'g', label: 'Glucides', unit: 'g', color: '#ffc561', bar: 'linear-gradient(90deg,#ffc561,#ff8a5c)' },
  { key: 'l', label: 'Lipides', unit: 'g', color: '#38d9ff', bar: '#38d9ff' },
];
const DaySummaryBar = ({ consumed, target, remaining, title = 'Ta journée' }) => {
  const [ready, setReady] = useState(false);
  useEffect(() => { const t = setTimeout(() => setReady(true), 120); return () => clearTimeout(t); }, []);
  const pct = key => { const goal = Number(target?.[key]) || 0; return goal > 0 ? Math.min(1, (Number(consumed?.[key]) || 0) / goal) : 0; };
  const over = key => { const goal = Number(target?.[key]) || 0; return goal > 0 && (Number(consumed?.[key]) || 0) > goal * 1.05; };
  const leftCal = Math.round(Number(remaining?.cal) || 0);
  return (
    <section className="ck-glow mb-3 grid grid-cols-[136px_1fr] items-center gap-3 rounded-[26px] border border-white/10 bg-white/[0.045] p-3.5 backdrop-blur-xl" aria-label={title}>
      <div className="relative h-[136px] w-[136px]">
        <div className="pointer-events-none absolute -inset-1 rounded-full border border-dashed border-emerald-300/20" style={{ animation: 'ck-spin 30s linear infinite' }}>
          <span className="absolute -top-[3px] left-1/2 h-1.5 w-1.5 rounded-full bg-[#5cffc8] shadow-[0_0_10px_#5cffc8]" />
        </div>
        <svg viewBox="0 0 172 172" className="absolute inset-0 h-full w-full -rotate-90 overflow-visible" aria-hidden="true">
          <defs>
            {REACTOR_RINGS.map(ring => (
              <linearGradient key={ring.key} id={`ck-r-${ring.key}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={ring.grad[0]} /><stop offset="1" stopColor={ring.grad[1]} /></linearGradient>
            ))}
            <filter id="ck-glow-f" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
          </defs>
          {REACTOR_RINGS.map(ring => {
            const circ = 2 * Math.PI * ring.r;
            return (
              <g key={ring.key}>
                <circle cx="86" cy="86" r={ring.r} fill="none" stroke="rgba(255,255,255,.07)" strokeWidth={ring.w} />
                <circle cx="86" cy="86" r={ring.r} fill="none" stroke={over(ring.key) ? '#ff5c8a' : `url(#ck-r-${ring.key})`} strokeWidth={ring.w} strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={circ * (1 - (ready ? pct(ring.key) : 0))} filter="url(#ck-glow-f)" style={{ transition: 'stroke-dashoffset 1.4s cubic-bezier(.2,.8,.2,1)' }} />
              </g>
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono text-[24px] font-semibold leading-none tracking-tight text-[#eef3f8]">{Math.round(Number(consumed?.cal) || 0)}</span>
          <span className="mt-1 text-[10px] tracking-[0.2em] text-[#93a0b0]">KCAL</span>
          <span className={`mt-1 font-mono text-[10px] ${leftCal < 0 ? 'text-[#ff8fae]' : 'text-[#5cffc8]'}`}>{leftCal < 0 ? `+${-leftCal} en trop` : `reste ${leftCal}`}</span>
        </div>
      </div>
      <div className="grid min-w-0 gap-2.5">
        {REACTOR_LEGEND.map(({ key, label, unit, color, bar }) => {
          const eaten = Math.round(Number(consumed?.[key]) || 0);
          const goal = Math.round(Number(target?.[key]) || 0);
          const left = Number(remaining?.[key]) || 0;
          return (
            <div key={key} className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color, boxShadow: `0 0 8px ${color}` }} />
                <span className="min-w-0 flex-1 truncate text-[11px] text-[#93a0b0]">{label}</span>
                <span className="whitespace-nowrap font-mono text-[12px] font-semibold text-[#eef3f8]">{eaten}<span className="text-[10px] font-normal text-[#6c7888]">/{goal}{unit}</span></span>
              </div>
              <div className="mt-1 h-[3px] overflow-hidden rounded-full bg-white/[0.07]"><div className="h-full rounded-full" style={{ width: `${ready ? pct(key) * 100 : 0}%`, background: over(key) ? '#ff5c8a' : bar, transition: 'width 1.4s cubic-bezier(.2,.8,.2,1)' }} /></div>
              {over(key) && <p className="mt-0.5 text-[10px] text-[#ff8fae]">+{Math.round(-left)}{unit} en trop</p>}
            </div>
          );
        })}
      </div>
    </section>
  );
};

const ObservationCard = ({ severity, title, description }) => {
  const cfg = {
    alert: { dot: 'bg-red-500', bg: 'bg-red-50' },
    warning: { dot: 'bg-amber-500', bg: 'bg-amber-50' },
    positive: { dot: 'bg-emerald-500', bg: 'bg-emerald-50' },
    info: { dot: 'bg-blue-500', bg: 'bg-blue-50' },
  };
  const c = cfg[severity] || cfg.info;
  return (
    <div className={`${c.bg} rounded-xl px-3 py-2.5`}>
      <div className="flex items-start gap-2.5">
        <div className={`w-2 h-2 ${c.dot} rounded-full mt-1.5 flex-shrink-0`} />
        <div className="flex-1 min-w-0">
          <div className="font-bold text-slate-800 text-sm leading-snug">{title}</div>
          {description && <div className="text-xs text-slate-600 mt-1 leading-relaxed">{description}</div>}
        </div>
      </div>
    </div>
  );
};

const DeltaChip = ({ value, unit, label, inverse = false }) => {
  if (!value || value === 0) return null;
  const isPositive = value > 0;
  const goodColor = 'bg-emerald-50 text-emerald-700 border-emerald-200';
  const badColor = 'bg-red-50 text-red-700 border-red-200';
  const isGood = inverse ? !isPositive : isPositive;
  const color = isGood ? goodColor : badColor;
  const Arrow = isPositive ? ArrowUp : ArrowDown;
  return (
    <div className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-bold border ${color}`}>
      <Arrow size={9} strokeWidth={3} />
      {Math.abs(value).toFixed(Math.abs(value) < 10 ? 1 : 0).replace(/\.0$/, '')}{unit}
      <span className="opacity-70 font-medium ml-0.5">{label}</span>
    </div>
  );
};

const TabBtn = ({ active, onClick, children, badge }) => (
  <button onClick={onClick} className={`relative flex-1 py-2.5 text-sm font-semibold transition-colors ${active ? 'text-slate-900' : 'text-slate-400 hover:text-slate-600'}`}>
    <span className="inline-flex items-center gap-1.5">
      {children}
      {badge > 0 && (
        <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${active ? 'bg-stone-900 text-white' : 'bg-stone-200 text-stone-600'}`}>
          {badge}
        </span>
      )}
    </span>
    {active && <div className="absolute bottom-0 left-1/4 right-1/4 h-0.5 bg-slate-900 rounded-full" />}
  </button>
);

const ActionProposalCard = ({ action, idx, plan, remaining, onApply, onRefuse, onAlternative }) => {
  const meal = plan.find(m => m.id === action.meal_id);
  const item = meal?.items.find(it => it.id === action.item_id);
  const typeConfig = {
    add_item: { icon: Plus, label: 'Ajouter', color: 'bg-emerald-500', border: 'border-emerald-200' },
    modify_item: { icon: Edit3, label: 'Modifier', color: 'bg-blue-500', border: 'border-blue-200' },
    remove_item: { icon: Trash2, label: 'Retirer', color: 'bg-red-500', border: 'border-red-200' },
    mark_consumed: { icon: Check, label: 'Marquer mangé', color: 'bg-violet-500', border: 'border-violet-200' },
    mark_skipped: { icon: X, label: 'Marquer sauté', color: 'bg-slate-500', border: 'border-slate-200' },
    replace_item: { icon: Repeat, label: 'Remplacer', color: 'bg-violet-600', border: 'border-violet-200' },
    replace_meal: { icon: Repeat, label: 'Nouveau repas', color: 'bg-indigo-600', border: 'border-indigo-200' },
  };
  const cfg = typeConfig[action.type] || typeConfig.add_item;
  const Icon = cfg.icon;
  const isApplied = action.applied === 'accepted';
  const isRefused = action.applied === 'refused';
  const isReplaced = action.applied === 'replaced';
  const impact = action.impact || {};

  return (
    <div className={`bg-white rounded-xl border ${cfg.border} p-3 ${isApplied ? 'opacity-60' : ''} ${isRefused ? 'opacity-40' : ''} ${isReplaced ? 'opacity-50' : ''}`}>
      <div className="flex items-start gap-2.5">
        <div className={`${cfg.color} rounded-lg p-1.5 flex-shrink-0`}>
          <Icon size={13} className="text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{cfg.label}</span>
            <span className="text-[10px] text-slate-400">→</span>
            <span className="text-[10px] font-semibold text-slate-700">{meal?.name || action.meal_id}</span>
          </div>
          {action.type === 'add_item' && (
            <div className="mt-0.5">
              <div className="font-bold text-slate-800 text-sm">{action.item?.name}</div>
              {action.item?.qty && <div className="text-xs text-slate-500">{action.item.qty}</div>}
            </div>
          )}
          {action.type === 'modify_item' && item && (
            <div className="mt-0.5">
              <div className="font-bold text-slate-800 text-sm">{item.name}</div>
              <div className="flex items-center gap-1.5 mt-0.5 text-xs">
                <span className="font-mono line-through text-slate-400">{item.qty}</span>
                <ArrowRight size={11} className="text-slate-400" />
                <span className="font-mono font-bold text-slate-800">{action.new_qty || item.qty}</span>
              </div>
            </div>
          )}
          {action.type === 'replace_item' && item && action.item && (
            <div className="mt-1 space-y-0.5">
              <div className="text-xs text-slate-400 line-through">{item.name} · {item.qty}</div>
              <div className="font-bold text-slate-800 text-sm flex items-center gap-1.5">
                <ArrowRight size={12} className="text-violet-500" /> {action.item.name}
              </div>
              <div className="text-xs text-slate-500">{action.item.qty}</div>
            </div>
          )}
          {action.type === 'replace_meal' && Array.isArray(action.replacement_items) && (
            <div className="mt-1 space-y-1">
              {action.replacement_items.map((replacement, replacementIdx) => (
                <div key={`${replacement.name}-${replacementIdx}`} className="text-xs text-slate-700">
                  <span className="font-bold">{replacement.name}</span>{replacement.qty ? ` · ${replacement.qty}` : ''}
                </div>
              ))}
            </div>
          )}
          {(action.type === 'remove_item' || action.type === 'mark_skipped') && item && (
            <div className="mt-0.5 font-bold text-slate-800 text-sm">
              <span className={action.type === 'remove_item' ? 'line-through opacity-60' : ''}>
                {item.name} {item.qty && <span className="font-normal text-slate-500">· {item.qty}</span>}
              </span>
            </div>
          )}
          {action.type === 'mark_consumed' && item && (
            <div className="mt-0.5 font-bold text-slate-800 text-sm">{item.name} {item.qty && <span className="font-normal text-slate-500">· {item.qty}</span>}</div>
          )}
          {(impact.cal || impact.p || impact.g || impact.l) && (
            <div className="flex flex-wrap gap-1 mt-1.5">
              <DeltaChip value={impact.cal} unit="" label=" kcal" inverse={remaining.cal < 100} />
              <DeltaChip value={impact.p} unit="g" label=" P" />
              <DeltaChip value={impact.g} unit="g" label=" G" />
              <DeltaChip value={impact.l} unit="g" label=" L" inverse={remaining.l < 5} />
            </div>
          )}
          {action.reason && (
            <div className="text-xs text-slate-600 mt-2 leading-relaxed">💡 {action.reason}</div>
          )}
          {action.applied === 'pending' && (
            <div className="flex gap-1.5 mt-2">
              <button onClick={() => onApply(idx)} className={`flex-1 ${cfg.color} hover:brightness-110 text-white font-bold text-xs py-1.5 px-2 rounded-lg flex items-center justify-center gap-1`}>
                <Check size={12} strokeWidth={3} /> Appliquer
              </button>
              <button onClick={() => onAlternative(idx)} className="px-2.5 bg-violet-50 hover:bg-violet-100 text-violet-700 font-semibold text-xs py-1.5 rounded-lg flex items-center justify-center gap-1 border border-violet-200" title="Demander une alternative à l'IA">
                <RotateCcw size={11} /> Autre
              </button>
              <button onClick={() => onRefuse(idx)} className="px-2.5 hover:bg-slate-100 text-slate-500 text-xs py-1.5 rounded-lg flex items-center justify-center gap-1 border border-slate-200">
                <X size={12} /> Refuser
              </button>
            </div>
          )}
          {isApplied && (
            <div className="flex items-center gap-1 text-xs font-bold text-emerald-700 mt-1.5">
              <Check size={12} strokeWidth={3} /> Appliqué
            </div>
          )}
          {isRefused && (
            <div className="flex items-center gap-1 text-xs font-semibold text-slate-400 mt-1.5">
              <X size={12} /> Refusé
            </div>
          )}
          {isReplaced && (
            <div className="flex items-center gap-1 text-xs font-semibold text-violet-600 mt-1.5">
              <RotateCcw size={11} /> {action.option_group ? 'Une autre solution a été choisie' : 'Alternative demandée à l’IA…'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const MealCard = ({ meal, status, realQty, isCollapsed, onToggleCollapse, onToggleItem, onValidateMeal, onSwapProtein, onSetRealQty, onUndoRecipe, onSwapFood, onAddManualFood, onAddManualConsumption, onScannerReady, favorites, onSaveFavorite, onDeleteFavorite, accent, recipeStrip = null }) => {
  const [openPickers, setOpenPickers] = useState({});
  // Vue simple : macros et idées de plats seulement à la demande.
  const [showMacros, setShowMacros] = useState(false);
  const [showRecipes, setShowRecipes] = useState(false);
  const [searchQueries, setSearchQueries] = useState({});
  const [inputDrafts, setInputDrafts] = useState({});
  const [addPanel, setAddPanel] = useState({ open: false, query: '', selected: null, grams: 100, mode: 'search' });
  const [manualEntry, setManualEntry] = useState({ name: '', qty: '', cal: '', p: '', g: '', l: '' });
  const [saveAsFavorite, setSaveAsFavorite] = useState(true);

  const togglePicker = (itemId) => setOpenPickers(p => ({ ...p, [itemId]: !p[itemId] }));
  const setSearch = (itemId, q) => setSearchQueries(s => ({ ...s, [itemId]: q }));

  // planItems = original plan (target fixe), allConsumedItems = tout ce qui est done (pour les rings)
  const planItems = meal.items.filter(i => !i.aiAdded);
  const mealConsumed = meal.items.reduce((acc, i) => {
    if (status[`${meal.id}-${i.id}`] === 'done') {
      const origGrams = parseGrams(i.qty);
      const realG = realQty?.[`${meal.id}-${i.id}`];
      const ratio = (realG !== undefined && origGrams && origGrams > 0) ? realG / origGrams : 1;
      acc.cal += i.cal * ratio; acc.p += i.p * ratio; acc.g += i.g * ratio; acc.l += i.l * ratio;
    }
    return acc;
  }, { cal: 0, p: 0, g: 0, l: 0 });
  const mealTarget = planItems.reduce((acc, i) => {
    acc.cal += i.cal; acc.p += i.p; acc.g += i.g; acc.l += i.l;
    return acc;
  }, { cal: 0, p: 0, g: 0, l: 0 });
  const allHandled = meal.items.every(i => status[`${meal.id}-${i.id}`]);

  return (
    <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
      <div role="button" tabIndex={0} aria-expanded={!isCollapsed} className={`flex items-center justify-between gap-3 cursor-pointer ${isCollapsed ? 'min-h-[52px] px-3 py-2' : 'p-3'}`} onClick={() => onToggleCollapse(meal.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggleCollapse(meal.id); } }}>
        <div className="flex items-center gap-3 min-w-0">
          {isCollapsed && allHandled
            ? <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white" aria-hidden="true"><Check size={16} strokeWidth={3} /></span>
            : <MealIcon meal={meal} />}
          <div className="min-w-0">
            <h2 className={`font-bold text-stone-900 flex items-center gap-1.5 flex-wrap ${isCollapsed ? 'text-[15px]' : 'text-[17px]'}`}>
              {meal.name}
              {meal.conditional && <span className="text-[11px] bg-stone-100 text-stone-600 px-1.5 py-0.5 rounded-full font-semibold">selon ta journée</span>}
            </h2>
            {!isCollapsed && (
              <p className="text-[12px] tabular-nums text-stone-500 mt-0.5">
                {meal.suggestedTime ? `vers ${meal.suggestedTime} · ` : ''}{mealConsumed.cal > 0 ? `${mealConsumed.cal.toFixed(0)} / ` : ''}{mealTarget.cal.toFixed(0)} kcal
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          {isCollapsed && (
            <span className="text-[12px] tabular-nums text-stone-500">
              {allHandled ? `${mealConsumed.cal.toFixed(0)} kcal · fait` : `${meal.suggestedTime ? `${meal.suggestedTime} · ` : ''}${mealTarget.cal.toFixed(0)} kcal`}
            </span>
          )}
          <span className="flex h-11 w-7 items-center justify-center text-stone-400" aria-hidden="true">{isCollapsed ? <ChevronDown size={18} /> : <ChevronUp size={18} />}</span>
        </div>
      </div>
      {!isCollapsed && (
        <>
        {showMacros && <p className="px-3 pb-2 text-[11px] tabular-nums text-stone-500">Prévu : P {mealTarget.p.toFixed(0)} · G {mealTarget.g.toFixed(0)} · L {mealTarget.l.toFixed(0)}</p>}
        <div className="px-1.5 pb-1.5 space-y-1">
          {meal.items.map(item => {
            const key = `${meal.id}-${item.id}`;
            const s = status[key];
            const swapType = item.swappable; // 'protein', 'feculents', 'legumes', 'fruits', 'fromages', or falsy
            const isSwappable = !!swapType;
            const isPickerOpen = !!openPickers[item.id];
            const searchQ = (searchQueries[item.id] || '').toLowerCase();

            // Aliments: recurrents from item's category, search across ALL categories
            const getCatKey = (t) => t === 'protein' ? 'proteines' : t === 'legumes_crudites' ? 'legumes' : t;
            const catKey = getCatKey(swapType);
            const catFoodList = isSwappable ? (ALIMENTS_DB[catKey] || []) : [];
            const allFoods = isSwappable ? Object.values(ALIMENTS_DB).flat() : [];
            const recurrentNames = isSwappable ? (RECURRENTS[catKey] || []) : [];
            const recurrentItems = recurrentNames.map(n => catFoodList.find(f => f.name === n) || allFoods.find(f => f.name === n)).filter(Boolean);
            const searchResults = searchQ.length >= 2
              ? allFoods.filter(f => f.name.toLowerCase().includes(searchQ)).slice(0, 10)
              : [];
            const parsedQty = parseQty(item.qty);
            const itemPortion = parsedQty?.unit === 'piece' ? portionFor(item.name) : null;
            const origGrams = itemPortion ? Math.round(parsedQty.value * itemPortion.grams) : (parseGrams(item.qty) || 100);
            // Ligne recalculée selon le grammage RÉEL saisi (si coché + différent du plan)
            const _realG = realQty?.[key];
            const _origG = parseGrams(item.qty);
            const _hasReal = s === 'done' && _realG !== undefined && _origG !== null && _origG > 0 && _realG !== _origG;
            const _ratio = _hasReal ? _realG / _origG : 1;
            const _r1 = (x) => Math.round((Number(x)||0) * _ratio * 10) / 10;
            const dispQty = _hasReal ? `${_realG} g` : item.qty;
            const dispCal = _hasReal ? Math.round((Number(item.cal)||0) * _ratio) : item.cal;
            const dispP = _hasReal ? _r1(item.p) : item.p;
            const dispG = _hasReal ? _r1(item.g) : item.g;
            const dispL = _hasReal ? _r1(item.l) : item.l;

            return (
              <div key={item.id}>
                <div
                  role="button"
                  tabIndex={0}
                  data-tour="item"
                  onClick={() => onToggleItem(meal.id, item.id)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggleItem(meal.id, item.id); } }}
                  className={`cursor-pointer w-full text-left flex items-center gap-2.5 p-3 sm:p-2.5 rounded-lg transition-all ${
                    s === 'done' ? 'bg-emerald-50 border border-emerald-200' :
                    s === 'skip' ? 'bg-stone-50 border border-stone-200 opacity-60' :
                    'bg-stone-50/60 border border-stone-100 active:bg-stone-100'
                  }`}>
                  <div className={`w-6 h-6 sm:w-5 sm:h-5 rounded flex items-center justify-center flex-shrink-0 ${
                    s === 'done' ? 'bg-emerald-500 text-white' :
                    s === 'skip' ? 'bg-slate-400 text-white' :
                    'border-2 border-slate-300'
                  }`}>
                    {s === 'done' && <Check size={14} className="sm:hidden" />}
                    {s === 'done' && <Check size={12} className="hidden sm:block" />}
                    {s === 'skip' && <X size={14} className="sm:hidden" />}
                    {s === 'skip' && <X size={12} className="hidden sm:block" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className={`text-sm font-medium ${s === 'skip' ? 'line-through text-slate-500' : 'text-slate-800'} flex items-center gap-1.5 flex-wrap`}>
                      {item.name} {item.qty && <span className="text-slate-500 font-normal">· {isRecipeItem(item) ? dispQty : friendlyQty(dispQty)}</span>}
                      {isRecipeItem(item)
                        ? <span className="text-[11px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded-full font-bold">Recette</span>
                        : item.aiAdded && <span className="text-[11px] bg-violet-100 text-violet-700 px-1.5 py-0.5 rounded-full font-bold">{item.manualAdded ? 'Manuel' : 'IA'}</span>}
                      {item.aiModified && <span className="text-[11px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded-full font-bold">mod.</span>}
                    </div>
                    {!item.suppl && showMacros && (
                      <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                        {Math.round(dispCal)} kcal · P {Math.round(dispP)} · G {Math.round(dispG)} · L {Math.round(dispL)}
                      </div>
                    )}
                  </div>
                  {isSwappable && (
                    <button
                      onClick={(e) => { e.stopPropagation(); togglePicker(item.id); }}
                      className={`flex h-11 w-11 items-center justify-center rounded-xl flex-shrink-0 transition-colors ${
                        isPickerOpen
                          ? `${accent.selectedBg} ${accent.selectedText}`
                          : 'text-slate-400 active:bg-white'
                      }`}
                      title="Changer l'aliment"
                      aria-label={isPickerOpen ? `Fermer le choix pour ${item.name}` : `Changer ${item.name}`}
                      aria-expanded={isPickerOpen}
                      data-tour="swap"
                    >
                      {isPickerOpen ? <X size={16} /> : <Repeat size={16} strokeWidth={2.2} />}
                    </button>
                  )}
                </div>

                {/* Recette : portion mangée, ingrédients, retour au plan */}
                {isRecipeItem(item) && (
                  <div className="border-t border-stone-200 bg-stone-50 px-3 py-2" onClick={e => e.stopPropagation()}>
                    {s === 'done' && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-stone-600">Portion mangée :</span>
                        {PORTION_CHOICES.map(value => {
                          const current = realQty[`${meal.id}-${item.id}`] ?? 1;
                          return (
                            <button key={value} type="button" onClick={() => onSetRealQty(meal.id, item.id, value)}
                              className={`min-h-9 min-w-9 rounded-lg px-2 text-xs font-bold ${current === value ? 'bg-amber-500 text-stone-950' : 'border border-stone-200 bg-white text-stone-700'}`}>
                              {portionLabel(value)}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {item.recipeIngredients?.length > 0 && (
                      <details className="mt-1.5 text-[12px] text-stone-700">
                        <summary className="min-h-9 cursor-pointer py-1 font-semibold">Voir les ingrédients ({item.recipeIngredients.length})</summary>
                        <ul className="mt-1 space-y-0.5 pb-1">
                          {item.recipeIngredients.map((ingredient, index) => <li key={index} className="flex justify-between gap-3"><span>{ingredient.name}</span><span className="font-mono text-stone-500">{ingredient.amount}</span></li>)}
                        </ul>
                      </details>
                    )}
                    {onUndoRecipe && (
                      <button type="button" onClick={() => onUndoRecipe(meal.id, item.id)} className="mt-1 min-h-9 text-xs font-semibold text-stone-600 underline underline-offset-2">
                        Revenir au plan prévu
                      </button>
                    )}
                  </div>
                )}

                {/* Réel : input grammage quand item coché */}
                {s === 'done' && !isRecipeItem(item) && parseGrams(item.qty) !== null && (
                  <div
                    className="flex items-center gap-2 px-3 py-1.5 bg-emerald-50/80 border-t border-emerald-100"
                    onClick={e => e.stopPropagation()}
                  >
                    <span className="text-[11px] text-emerald-700 font-semibold">Réel :</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={inputDrafts[`${meal.id}-${item.id}`] !== undefined
                        ? inputDrafts[`${meal.id}-${item.id}`]
                        : String(realQty[`${meal.id}-${item.id}`] ?? parseGrams(item.qty) ?? '')}
                      onFocus={e => {
                        const cur = realQty[`${meal.id}-${item.id}`] ?? parseGrams(item.qty);
                        setInputDrafts(d => ({ ...d, [`${meal.id}-${item.id}`]: String(cur ?? '') }));
                        e.target.select();
                      }}
                      onChange={e => {
                        const raw = e.target.value;
                        setInputDrafts(d => ({ ...d, [`${meal.id}-${item.id}`]: raw }));
                        const v = parseFloat(raw.replace(',', '.'));
                        if (!isNaN(v) && v > 0) onSetRealQty(meal.id, item.id, realCountFromInput(item, v).value);
                      }}
                      onBlur={() => setInputDrafts(d => { const n={...d}; delete n[`${meal.id}-${item.id}`]; return n; })}
                      className="w-16 text-center text-sm font-bold text-emerald-800 bg-white border border-emerald-300 rounded-md px-1.5 py-0.5 focus:outline-none focus:ring-1 focus:ring-emerald-400"
                    />
                    <span className="text-[11px] text-emerald-600">{realUnitLabel(item)}</span>
                    {(() => {
                      const draft = parseFloat(String(inputDrafts[`${meal.id}-${item.id}`] ?? '').replace(',', '.'));
                      const conv = realCountFromInput(item, draft);
                      return conv.converted ? (
                        <span className="text-[11px] text-emerald-700 font-medium">{conv.grams} g = {String(conv.value).replace('.', ',')} œuf(s)</span>
                      ) : null;
                    })()}
                    {realQty[`${meal.id}-${item.id}`] !== undefined &&
                     realQty[`${meal.id}-${item.id}`] !== parseGrams(item.qty) &&
                     inputDrafts[`${meal.id}-${item.id}`] === undefined && (() => {
                      const diff = realQty[`${meal.id}-${item.id}`] - parseGrams(item.qty);
                      const piece = parseQty(item.qty)?.unit === 'piece';
                      return (
                        <span className="text-[11px] text-emerald-600 font-medium">
                          ({diff > 0 ? '+' : ''}{piece ? String(Math.round(diff * 10) / 10).replace('.', ',') : Math.round(diff)}{piece ? '' : 'g'} vs plan)
                        </span>
                      );
                    })()}
                  </div>
                )}

                {/* Universal food picker */}
                {isSwappable && isPickerOpen && (
                  <div className="bg-white/80 rounded-lg mt-1 mb-1 p-2 border border-slate-200" onClick={e => e.stopPropagation()}>
                    <div className="text-[11px] font-bold uppercase tracking-widest text-slate-500 px-1 mb-2">
                      Changer · {origGrams}g
                    </div>

                    {/* Recurrents */}
                    {recurrentItems.length > 0 && (
                      <div className="mb-2">
                        <div className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider px-1 mb-1">⭐ Récurrents</div>
                        <div className="flex flex-wrap gap-1">
                          {recurrentItems.map(food => {
                            const cal = Math.round(food.cal * origGrams / 100);
                            const p = Math.round(food.p * origGrams / 10) / 10;
                            const isSelected = item.name === food.name;
                            return (
                              <button
                                key={food.name}
                                onClick={() => onSwapFood(meal.id, item.id, food, origGrams)}
                                className={`text-left px-2 py-1.5 rounded-lg border transition-all text-[11px] ${
                                  isSelected
                                    ? `${accent.selectedBg} ${accent.selectedBorder} ${accent.selectedText} font-bold`
                                    : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                                }`}
                              >
                                <div className="font-semibold leading-tight">{food.name}</div>
                                <div className="text-slate-500 text-[11px] mt-0.5">{cal} kcal · P{p}g</div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Search bar */}
                    <div className="relative">
                      <input
                        type="text"
                        placeholder="🔍 Rechercher parmi 863 aliments (toutes catégories)..."
                        value={searchQueries[item.id] || ''}
                        onChange={e => setSearch(item.id, e.target.value)}
                        className="w-full text-[12px] px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                      />
                    </div>

                    {/* Search results */}
                    {searchResults.length > 0 && (
                      <div className="mt-1 space-y-0.5 max-h-48 overflow-y-auto">
                        {searchResults.map(food => {
                          const cal = Math.round(food.cal * origGrams / 100);
                          const p = Math.round(food.p * origGrams / 10) / 10;
                          const g_ = Math.round(food.g * origGrams / 10) / 10;
                          const l_ = Math.round(food.l * origGrams / 10) / 10;
                          const isSelected = item.name === food.name;
                          return (
                            <button
                              key={food.name}
                              onClick={() => { onSwapFood(meal.id, item.id, food, origGrams); setSearch(item.id, ''); }}
                              className={`w-full text-left flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border transition-all ${
                                isSelected
                                  ? `${accent.selectedBg} ${accent.selectedBorder}`
                                  : 'bg-white border-transparent hover:border-slate-200'
                              }`}
                            >
                              <div className="flex-1 min-w-0">
                                {isSelected && <Check size={11} className={`${accent.selectedIcon} inline mr-1`} strokeWidth={3} />}
                                <span className={`text-sm font-medium ${isSelected ? accent.selectedText : 'text-slate-800'}`}>
                                  {food.name}
                                </span>
                              </div>
                              <div className="flex gap-1 flex-shrink-0 text-[11px]">
                                <span className="bg-orange-50 text-orange-600 px-1.5 py-0.5 rounded font-bold">{cal}</span>
                                <span className="bg-emerald-50 text-emerald-600 px-1.5 py-0.5 rounded font-bold">P{p}</span>
                                <span className="bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded font-bold hidden sm:inline">G{g_}</span>
                                <span className="bg-pink-50 text-pink-600 px-1.5 py-0.5 rounded font-bold hidden sm:inline">L{l_}</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {searchQ.length >= 2 && searchResults.length === 0 && (
                      <div className="text-center py-2 text-[11px] text-slate-400">Aucun résultat pour "{searchQueries[item.id]}"</div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {/* Actions du repas : l'essentiel d'abord, le reste à la demande */}
        <div className="mt-1 border-t border-slate-100 px-2 pb-1 pt-2.5">
          {!allHandled && (
            <div className={`grid gap-2 ${recipeStrip ? 'grid-cols-[minmax(0,1fr)_auto]' : 'grid-cols-1'}`}>
              <button data-tour="validate" type="button" onClick={(e) => { e.stopPropagation(); onValidateMeal(meal.id); }} className="min-h-12 rounded-2xl bg-stone-900 px-4 text-[15px] font-bold text-white active:bg-stone-800">
                J’ai tout mangé
              </button>
              {recipeStrip && (
                <button type="button" aria-expanded={showRecipes} onClick={(e) => { e.stopPropagation(); setShowRecipes(v => !v); }} className={`min-h-12 rounded-2xl border px-4 text-sm font-semibold ${showRecipes ? 'border-stone-900 bg-stone-100 text-stone-900' : 'border-stone-200 text-stone-700'}`}>
                  {showRecipes ? 'Fermer' : 'Autre plat'}
                </button>
              )}
            </div>
          )}
          {showRecipes && recipeStrip && <div className="mt-2" onClick={e => e.stopPropagation()}>{recipeStrip}</div>}
          {!addPanel.open ? (
            <div className="mt-1 flex flex-wrap items-center justify-center gap-x-1">
              <button
                data-tour="add"
                type="button"
                onClick={(e) => { e.stopPropagation(); setAddPanel({ open: true, query: '', selected: null, grams: 100, mode: 'search' }); }}
                className="min-h-11 px-3 text-xs font-semibold text-stone-500 active:text-stone-800"
              >
                ＋ Ajouter un extra
              </button>
              <span className="text-stone-300" aria-hidden="true">·</span>
              <button type="button" aria-pressed={showMacros} onClick={(e) => { e.stopPropagation(); setShowMacros(v => !v); }} className="min-h-11 px-3 text-xs font-semibold text-stone-500 active:text-stone-800">
                {showMacros ? 'Masquer les macros' : 'Voir les macros'}
              </button>
            </div>
          ) : (
            <div className="bg-slate-50 rounded-xl border border-slate-200 p-3" onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold uppercase tracking-widest text-slate-500">Ajouter à {meal.name}</span>
                <button onClick={() => setAddPanel({ open: false, query: '', selected: null, grams: 100 })}
                  className="text-slate-400 hover:text-slate-600 text-sm font-bold px-1">✕</button>
              </div>

              {!addPanel.selected ? (
                <>
                  {/* Recherche locale, scanner ou saisie exacte sans appel IA */}
                  <div className="flex gap-1 mb-2">
                    <button onClick={e=>{e.stopPropagation();setAddPanel(p=>({...p,mode:'favorites',query:''}))}}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${addPanel.mode==='favorites'?'bg-amber-500 text-white':'bg-slate-100 text-slate-500'}`}>
                      ⭐ Favoris
                    </button>
                    <button onClick={e=>{e.stopPropagation();setAddPanel(p=>({...p,mode:'search',scanResult:null,scanError:null}))}}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${addPanel.mode==='search'?'bg-slate-800 text-white':'bg-slate-100 text-slate-500'}`}>
                      🔍 Recherche
                    </button>
                    <button onClick={e=>{e.stopPropagation();setAddPanel(p=>({...p,mode:'scan',query:''}))}}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${addPanel.mode==='scan'?'bg-slate-800 text-white':'bg-slate-100 text-slate-500'}`}>
                      📷 Scanner
                    </button>
                    <button onClick={e=>{e.stopPropagation();setAddPanel(p=>({...p,mode:'manual',query:''}))}}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${addPanel.mode==='manual'?'bg-slate-800 text-white':'bg-slate-100 text-slate-500'}`}>
                      ✏️ Manuel
                    </button>
                  </div>

                  {addPanel.mode === 'search' && (
                    <input
                      autoFocus
                      type="text"
                      placeholder="🔍 Rechercher parmi 863 aliments..."
                      value={addPanel.query}
                      onChange={e => setAddPanel(p => ({ ...p, query: e.target.value }))}
                      className="w-full text-[12px] px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-slate-400 mb-2"
                    />
                  )}

                  {addPanel.mode === 'favorites' && (
                    <div className="space-y-2">
                      {favorites.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-3 py-5 text-center text-xs text-slate-500">
                          Aucun favori. Enregistre ton prochain aliment manuel pour le retrouver ici.
                        </div>
                      ) : favorites.map(favorite => (
                        <div key={favorite.id} className="flex items-center gap-2 rounded-xl border border-amber-100 bg-white p-2">
                          <button onClick={() => {
                            onAddManualConsumption(meal.id, favoriteToEntry(favorite));
                            setAddPanel({ open: false, query: '', selected: null, grams: 100, mode: 'search' });
                          }} className="min-w-0 flex-1 text-left">
                            <div className="truncate text-sm font-bold text-slate-800">⭐ {favorite.name}</div>
                            <div className="text-[11px] text-slate-500">{favorite.portion} · {favorite.calories} kcal · P{favorite.protein} · G{favorite.carbs} · L{favorite.fat}</div>
                          </button>
                          <button onClick={() => onDeleteFavorite(favorite.id)} className="min-h-10 min-w-10 rounded-lg bg-red-50 text-red-500" aria-label={`Supprimer ${favorite.name}`}>✕</button>
                        </div>
                      ))}
                    </div>
                  )}

                  {addPanel.mode === 'manual' && (
                    <div className="space-y-2">
                      <p className="text-[11px] text-slate-500">Recopie les macros totales indiquées par Starbucks ou l’étiquette.</p>
                      <input
                        type="text"
                        value={manualEntry.name}
                        onChange={e => setManualEntry(v => ({ ...v, name: e.target.value }))}
                        placeholder="Ex. Latte Starbucks"
                        className="w-full text-sm px-3 py-2.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-violet-400"
                      />
                      <input
                        type="text"
                        value={manualEntry.qty}
                        onChange={e => setManualEntry(v => ({ ...v, qty: e.target.value }))}
                        placeholder="Quantité (ex. Grande 473 ml)"
                        className="w-full text-sm px-3 py-2.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-violet-400"
                      />
                      <div className="grid grid-cols-4 gap-1.5">
                        {[
                          ['cal', 'kcal'], ['p', 'P (g)'], ['g', 'G (g)'], ['l', 'L (g)']
                        ].map(([key, label]) => (
                          <label key={key} className="bg-white border border-slate-200 rounded-lg p-1.5 text-center">
                            <span className="block text-[11px] text-slate-500 mb-1">{label}</span>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={manualEntry[key]}
                              onFocus={e => e.target.select()}
                              onChange={e => setManualEntry(v => ({ ...v, [key]: e.target.value }))}
                              className="w-full text-sm font-bold text-center text-slate-800 focus:outline-none"
                            />
                          </label>
                        ))}
                      </div>
                      <label className="flex min-h-11 items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 text-sm font-semibold text-amber-800">
                        <input type="checkbox" checked={saveAsFavorite} onChange={e => setSaveAsFavorite(e.target.checked)} className="h-4 w-4 accent-amber-500" />
                        ⭐ Enregistrer dans mes favoris
                      </label>
                      <button
                        disabled={!manualEntry.name.trim() || manualEntry.cal === ''}
                        onClick={() => {
                          if (saveAsFavorite) onSaveFavorite(manualEntry);
                          onAddManualConsumption(meal.id, manualEntry);
                          setManualEntry({ name: '', qty: '', cal: '', p: '', g: '', l: '' });
                          setAddPanel({ open: false, query: '', selected: null, grams: 100, mode: 'search' });
                        }}
                        className="w-full py-2.5 rounded-xl bg-violet-600 disabled:bg-slate-300 text-white font-bold text-sm"
                      >
                        ✓ Ajouter sans utiliser l’IA
                      </button>
                    </div>
                  )}

                  {addPanel.mode === 'scan' && (
                    <div className="space-y-2">
                      <p className="text-[11px] text-slate-500 text-center">Détection automatique du code-barre</p>
                      <button
                        onClick={async e => {
                          e.stopPropagation();
                          try {
                            const stream = await navigator.mediaDevices.getUserMedia({
                              video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }
                            });
                            onScannerReady(meal.id, meal.name, stream);
                          } catch(err) {
                            if (!navigator.mediaDevices?.getUserMedia) {
                              alert('Camera non disponible sur ce navigateur.');
                            } else if (err.name === 'NotAllowedError') {
                              alert('Permission refusee. Reglages iPhone: Safari > Camera > Autoriser');
                            } else {
                              onScannerReady(meal.id, meal.name, null);
                            }
                          }
                        }}
                        className="w-full py-4 rounded-xl bg-slate-900 text-white font-bold flex items-center justify-center gap-3 active:bg-slate-700"
                      >
                        <span className="text-2xl">📷</span>
                        <span>Ouvrir le scanner</span>
                      </button>
                    </div>
                  )}

                  {addPanel.mode === 'scan' && addPanel.scanResult && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-3 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                        {addPanel.scanResult.image && <img src={addPanel.scanResult.image} alt="" className="w-14 h-14 object-contain rounded-lg flex-shrink-0"/>}
                        <div className="flex-1 min-w-0">
                          <div className="font-bold text-slate-800 text-sm">{addPanel.scanResult.name}</div>
                          {addPanel.scanResult.brand && <div className="text-[11px] text-slate-500">{addPanel.scanResult.brand}</div>}
                          <div className="flex gap-1 mt-1 flex-wrap text-[11px]">
                            <span className="bg-orange-100 text-orange-700 px-1.5 py-0.5 rounded-full font-bold">{addPanel.scanResult.cal} kcal</span>
                            <span className="bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded-full font-bold">P{addPanel.scanResult.p}g</span>
                            <span className="bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded-full font-bold">G{addPanel.scanResult.g}g</span>
                            <span className="bg-pink-100 text-pink-700 px-1.5 py-0.5 rounded-full font-bold">L{addPanel.scanResult.l}g</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-600">Grammage :</span>
                        <input type="text" inputMode="decimal" value={addPanel.grams} onFocus={e=>e.target.select()}
                          onChange={e=>setAddPanel(p=>({...p,grams:parseFloat(e.target.value)||100}))}
                          className="w-16 text-center font-bold border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-slate-400"/>
                        <span className="text-slate-500 text-xs">g</span>
                        <span className="flex-1 text-right text-xs font-bold text-orange-600">→ {Math.round(addPanel.scanResult.cal * addPanel.grams / 100)} kcal</span>
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => {
                          const f = addPanel.grams/100; const r = addPanel.scanResult;
                          onAddManualFood(meal.id, {name:r.name,qty:`${addPanel.grams} g`,cal:Math.round(r.cal*f*10)/10,p:Math.round(r.p*f*10)/10,g:Math.round(r.g*f*10)/10,l:Math.round(r.l*f*10)/10}, addPanel.grams);
                          setAddPanel({open:false,query:'',selected:null,grams:100,mode:'search'});
                        }} className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-violet-500 to-indigo-500 text-white font-bold text-sm">✓ Ajouter</button>
                        <button onClick={()=>setAddPanel(p=>({...p,scanResult:null,scanError:null}))} className="px-3 py-2.5 rounded-xl bg-slate-100 text-slate-600 text-sm font-semibold">↩</button>
                      </div>
                    </div>
                  )}
                  {addPanel.query.length >= 2 && (() => {
                    const allFoods = Object.values(ALIMENTS_DB).flat();
                    const results = allFoods.filter(f => f.name.toLowerCase().includes(addPanel.query.toLowerCase())).slice(0, 8);
                    return results.length > 0 ? (
                      <div className="space-y-0.5 max-h-48 overflow-y-auto">
                        {results.map(food => (
                          <button
                            key={food.name}
                            onClick={() => setAddPanel(p => ({ ...p, selected: food, grams: portionFor(food.name)?.grams || 100 }))}
                            className="w-full text-left flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-transparent hover:border-slate-200 hover:bg-white transition-all"
                          >
                            <span className="text-sm font-medium text-slate-800 flex-1">{food.name}</span>
                            <div className="flex gap-1 text-[11px] flex-shrink-0">
                              <span className="bg-orange-50 text-orange-600 px-1.5 py-0.5 rounded font-bold">{food.cal} kcal</span>
                              <span className="bg-emerald-50 text-emerald-600 px-1.5 py-0.5 rounded font-bold">P{food.p}</span>
                            </div>
                          </button>
                        ))}
                      </div>
                    ) : <div className="text-center py-2 text-[11px] text-slate-400">Aucun résultat</div>;
                  })()}
                </>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 bg-white rounded-lg p-2.5 border border-slate-200">
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-bold text-slate-800">{addPanel.selected.name}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {Math.round(addPanel.selected.cal * addPanel.grams / 100)} kcal · P{Math.round(addPanel.selected.p * addPanel.grams / 10)/10}g · G{Math.round(addPanel.selected.g * addPanel.grams / 10)/10}g · L{Math.round(addPanel.selected.l * addPanel.grams / 10)/10}g
                      </div>
                    </div>
                    <button onClick={() => setAddPanel(p => ({ ...p, selected: null }))}
                      className="text-slate-400 hover:text-slate-600 text-xs px-1">✕</button>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[12px] text-slate-600 font-semibold">Grammage :</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={addPanel.grams}
                      onFocus={e => e.target.select()}
                      onChange={e => {
                        const v = parseFloat(e.target.value);
                        setAddPanel(p => ({ ...p, grams: isNaN(v) ? e.target.value : v }));
                      }}
                      className="w-20 text-center text-sm font-bold text-slate-800 bg-white border border-slate-300 rounded-md px-2 py-1 focus:outline-none focus:ring-1 focus:ring-slate-400"
                    />
                    <span className="text-[12px] text-slate-500">g</span>
                  </div>
                  {portionShortcuts(addPanel.selected).length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {portionShortcuts(addPanel.selected).map(sc => (
                        <button key={sc.count} type="button"
                          onClick={() => setAddPanel(p => ({ ...p, grams: sc.grams }))}
                          className={`px-2.5 py-1.5 rounded-lg border text-[12px] font-semibold ${Number(addPanel.grams) === sc.grams ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-700 border-slate-200'}`}>
                          {sc.label}
                        </button>
                      ))}
                    </div>
                  )}
                  <button
                    onClick={() => {
                      const grams = parseFloat(addPanel.grams) || 100;
                      const food = addPanel.selected;
                      setAddPanel({ open: false, query: '', selected: null, grams: 100, mode: 'search' });
                      if (food) onAddManualFood(meal.id, food, grams);
                    }}
                    className="w-full py-2 rounded-lg bg-slate-800 text-white text-sm font-bold hover:bg-slate-700 transition-colors"
                  >
                    ✓ Ajouter au {meal.name}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
        </>
      )}
    </div>
  );
};



// ===== ADMIN PANEL =====
// Mot de passe hashé SHA-256 (jamais stocker en clair)
const ADMIN_HASH = 'f1f8c29f3f502af3eb7f61feb816b963e3c811612f8f99676a81b3fc50d46d3f';
const checkAdminPwd = async (input) => {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,'0')).join('') === ADMIN_HASH;
};

const AdminPanel = ({ profiles, onClose, onSavePlan }) => {
  const [authed, setAuthed] = useState(false);
  const [pwd, setPwd] = useState('');
  const [pwdError, setPwdError] = useState(false);
  const [selProfile, setSelProfile] = useState(profiles[0] || '');
  const [selMode, setSelMode] = useState('');
  const [editItem, setEditItem] = useState(null); // {mealIdx, itemIdx, ...item}
  const [addingTo, setAddingTo] = useState(null); // mealIdx

  const modes = MODES_BY_PROFILE[selProfile] || [];
  const activeMode = selMode || modes[0]?.id || '';
  const userId = `${selProfile}-${activeMode}`;
  const [plan, setPlan] = useState(() => {
    const uid = `${selProfile}-${activeMode}`;
    try {
      // Try app storage key first, fall back to original plan
      const appKey = `coach-nutrition:plan-${uid}`;
      const saved = localStorage.getItem(appKey);
      return saved ? JSON.parse(saved) : deepClone(USERS[uid]?.plan || []);
    } catch { return deepClone(USERS[userId]?.plan || []); }
  });

  // Reload plan when profile/mode changes
  useEffect(() => {
    const uid = `${selProfile}-${activeMode}`;
    try {
      const appKey = `coach-nutrition:plan-${uid}`;
      const saved = localStorage.getItem(appKey);
      setPlan(saved ? JSON.parse(saved) : deepClone(USERS[uid]?.plan || []));
    } catch { setPlan(deepClone(USERS[uid]?.plan || [])); }
    setEditItem(null); setAddingTo(null);
  }, [selProfile, activeMode]);

  const savePlan = () => {
    onSavePlan(selProfile, activeMode, plan);
    alert('✅ Plan sauvegardé ! Les changements sont actifs immédiatement.');
  };

  const resetPlan = () => {
    if (!window.confirm("Reset plan ?")) return;
    const uid = `${selProfile}-${activeMode}`;
    const fresh = deepClone(USERS[uid]?.plan || []);
    setPlan(fresh);

  };

  const updateItem = (mealIdx, itemIdx, updates) => {
    setPlan(prev => {
      const p = deepClone(prev);
      p[mealIdx].items[itemIdx] = { ...p[mealIdx].items[itemIdx], ...updates };
      return p;
    });
  };

  const deleteItem = (mealIdx, itemIdx) => {
    if (!window.confirm('Supprimer cet aliment ?')) return;
    setPlan(prev => { const p = deepClone(prev); p[mealIdx].items.splice(itemIdx, 1); return p; });
  };

  const addItem = (mealIdx, newItem) => {
    setPlan(prev => {
      const p = deepClone(prev);
      p[mealIdx].items.push({ id: `item-${Date.now()}`, ...newItem });
      return p;
    });
    setAddingTo(null);
  };

  const addMeal = () => {
    const num = plan.length + 1;
    const icons = ['🍳','🥗','🍽️','🌙','💪','🍎','☀️','🌅','🥣','🌆'];
    const newMeal = {
      id: `meal-custom-${Date.now()}`,
      name: `Meal ${num}`,
      icon: icons[num % icons.length] || '🍽️',
      color: 'from-slate-100 to-slate-50',
      border: 'border-slate-200',
      items: []
    };
    setPlan(prev => [...prev, newMeal]);
  };

  const deleteMeal = (mealIdx) => {
    if (!window.confirm("Supprimer ce meal ?")) return;
    setPlan(prev => prev.filter((_, i) => i !== mealIdx));
  };

  const updateMealName = (mealIdx, name) => {
    setPlan(prev => { const p = deepClone(prev); p[mealIdx].name = name; return p; });
  };

  if (!authed) return (
    <div className="fixed inset-0 bg-black/90 z-[100] flex items-center justify-center p-4">
      <div className="bg-[#1a1a2e] border border-white/10 rounded-3xl p-8 w-full max-w-sm space-y-6">
        <div className="text-center">
          <div className="text-4xl mb-3">🔐</div>
          <h2 className="text-xl font-bold text-white">Accès Administrateur</h2>
          <p className="text-white/40 text-sm mt-1">Zone réservée au coach</p>
        </div>
        <div className="space-y-3">
          <input
            type="password" autoFocus
            value={pwd} onChange={e => { setPwd(e.target.value); setPwdError(false); }}
            onKeyDown={e => { if (e.key === 'Enter') { checkAdminPwd(pwd).then(ok => { if (ok) setAuthed(true); else setPwdError(true); }); } }}
            placeholder="Mot de passe"
            className={`w-full bg-white/10 text-white placeholder-white/30 border ${pwdError ? 'border-red-500' : 'border-white/20'} rounded-2xl px-5 py-4 text-center text-lg tracking-widest focus:outline-none focus:border-violet-500`}
          />
          {pwdError && <p className="text-red-400 text-sm text-center">Mot de passe incorrect</p>}
          <button
            onClick={async () => { const ok = await checkAdminPwd(pwd); if (ok) setAuthed(true); else setPwdError(true); }}
            className="w-full py-4 rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-600 text-white font-bold text-lg hover:opacity-90 transition-opacity"
          >Entrer</button>
        </div>
        <button onClick={onClose} className="w-full text-white/30 text-sm hover:text-white/60 transition-colors">Annuler</button>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 bg-[#0d0d1a] z-[100] overflow-y-auto">
      {/* Admin Header */}
      <div className="sticky top-0 bg-[#0d0d1a]/95 backdrop-blur border-b border-white/10 px-4 py-3 z-10">
        <div className="flex items-center justify-between max-w-3xl mx-auto">
          <div className="flex items-center gap-2">
            <span className="text-xl">⚙️</span>
            <div>
              <h1 className="text-white font-bold text-base">Admin — Modifier le plan</h1>
              <p className="text-white/40 text-[10px]">Mode coach</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={resetPlan} className="px-3 py-1.5 rounded-lg bg-white/10 text-white/60 text-xs font-semibold hover:bg-white/20">↺ Reset</button>
            <button onClick={savePlan} className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-indigo-600 text-white text-xs font-bold hover:opacity-90">💾 Sauvegarder</button>
            <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg bg-white/10 text-white/60 hover:bg-white/20">✕</button>
          </div>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 py-4 space-y-4 pb-20">
        {/* Profile + Mode selectors */}
        <div className="flex gap-2 flex-wrap">
          {profiles.map(pid => (
            <button key={pid} onClick={() => { setSelProfile(pid); setSelMode(''); }}
              className={`px-4 py-2 rounded-xl text-sm font-bold transition-all ${selProfile === pid ? 'bg-violet-600 text-white' : 'bg-white/10 text-white/60 hover:bg-white/20'}`}
            >{BASE_PROFILE[pid]?.name || pid}</button>
          ))}
        </div>
        <div className="flex gap-2 flex-wrap">
          {modes.map(m => (
            <button key={m.id} onClick={() => setSelMode(m.id)}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all ${activeMode === m.id ? 'bg-indigo-600 text-white' : 'bg-white/10 text-white/50 hover:bg-white/20'}`}
            >{m.label}</button>
          ))}
        </div>

        {/* Meals */}
        {plan.map((meal, mealIdx) => (
          <div key={meal.id} className="bg-white/5 border border-white/10 rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 bg-white/5 border-b border-white/10">
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <span className="text-lg flex-shrink-0">{meal.icon || '🍽️'}</span>
                {editingMealName === mealIdx ? (
                  <input autoFocus value={meal.name}
                    onChange={e => updateMealName(mealIdx, e.target.value)}
                    onBlur={() => setEditingMealName(null)}
                    onKeyDown={e => e.key === 'Enter' && setEditingMealName(null)}
                    className="bg-white/20 text-white text-sm font-bold rounded px-2 py-0.5 focus:outline-none focus:ring-1 focus:ring-white/50 flex-1 min-w-0"
                  />
                ) : (
                  <button onClick={() => setEditingMealName(mealIdx)} className="text-white font-bold text-sm text-left hover:text-white/70 truncate">
                    {meal.name} ✏️
                  </button>
                )}
              </div>
              <div className="flex gap-1.5 flex-shrink-0">
                <button onClick={() => setAddingTo(addingTo === mealIdx ? null : mealIdx)}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600/30 text-emerald-400 text-xs font-bold hover:bg-emerald-600/50">+ Aliment</button>
                <button onClick={() => deleteMeal(mealIdx)}
                  className="px-2 py-1 rounded-lg bg-red-600/20 text-red-400 text-xs font-bold hover:bg-red-600/40">🗑️</button>
              </div>
            </div>

            {/* Add item form */}
            {addingTo === mealIdx && (
              <AddItemForm onAdd={item => addItem(mealIdx, item)} onCancel={() => setAddingTo(null)} />
            )}

            {/* Items */}
            <div className="divide-y divide-white/5">
              {meal.items.filter(i => !i.aiAdded).map((item, itemIdx) => (
                <div key={item.id}>
                  {editItem?.mealIdx === mealIdx && editItem?.itemIdx === itemIdx ? (
                    <EditItemForm
                      item={item}
                      onSave={updates => { updateItem(mealIdx, itemIdx, updates); setEditItem(null); }}
                      onCancel={() => setEditItem(null)}
                    />
                  ) : (
                    <div className="flex items-center gap-3 px-4 py-2.5 hover:bg-white/5">
                      <div className="flex-1 min-w-0">
                        <div className="text-white text-sm font-medium">{item.name}</div>
                        <div className="text-white/40 text-[10px]">{item.qty} · {item.cal} kcal · P{item.p} · G{item.g} · L{item.l}</div>
                      </div>
                      <div className="flex gap-1.5 flex-shrink-0">
                        <button onClick={() => setEditItem({ mealIdx, itemIdx, ...item })}
                          className="w-7 h-7 flex items-center justify-center rounded-lg bg-blue-600/20 text-blue-400 hover:bg-blue-600/40 text-sm">✏️</button>
                        <button onClick={() => deleteItem(mealIdx, itemIdx)}
                          className="w-7 h-7 flex items-center justify-center rounded-lg bg-red-600/20 text-red-400 hover:bg-red-600/40 font-bold text-sm">✕</button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};


// Helper: cherche dans ALIMENTS_DB par nom
function searchAlimentsDB(query) {
  const q = query.toLowerCase().trim();
  if (q.length < 2) return [];
  const allFoods = Object.values(ALIMENTS_DB).flat();
  return allFoods.filter(f => f.name.toLowerCase().includes(q)).slice(0, 6);
}

// Helper: calcule les macros depuis les valeurs pour 100g × grammage
function calcMacros(food100g, grams) {
  const f = grams / 100;
  return {
    cal: Math.round(food100g.cal * f * 10) / 10,
    p:   Math.round(food100g.p   * f * 10) / 10,
    g:   Math.round(food100g.g   * f * 10) / 10,
    l:   Math.round(food100g.l   * f * 10) / 10,
  };
}

const AdminFoodInput = ({ initialName='', initialQty='100 g', initialCal='', initialP='', initialG='', initialL='', accentColor='blue', onSave, onCancel, label='Valider' }) => {
  const [name, setName] = useState(initialName);
  const [qty, setQty] = useState(initialQty);
  const [cal, setCal] = useState(String(initialCal));
  const [p, setP] = useState(String(initialP));
  const [g, setG] = useState(String(initialG));
  const [l, setL] = useState(String(initialL));
  const [suggestions, setSuggestions] = useState([]);
  const [food100g, setFood100g] = useState(null); // macros pour 100g du food sélectionné
  const [manualMacros, setManualMacros] = useState(false);

  const accent = accentColor === 'blue'
    ? { border:'border-blue-500', bg:'bg-blue-950/40', btn:'bg-blue-600 hover:bg-blue-700', ring:'focus:ring-blue-500', suggestion:'hover:bg-blue-900/40' }
    : { border:'border-emerald-500', bg:'bg-emerald-950/40', btn:'bg-emerald-600 hover:bg-emerald-700', ring:'focus:ring-emerald-500', suggestion:'hover:bg-emerald-900/40' };

  const parseGrams = (qtyStr) => {
    const m = String(qtyStr).match(/^(\d+(?:\.\d+)?)/);
    return m ? parseFloat(m[1]) : 100;
  };

  const handleNameChange = (val) => {
    setName(val);
    setFood100g(null);
    setSuggestions(searchAlimentsDB(val));
    setManualMacros(true);
  };

  const selectFood = (food) => {
    setName(food.name);
    setFood100g(food);
    setSuggestions([]);
    setManualMacros(false);
    const grams = parseGrams(qty) || 100;
    const macros = calcMacros(food, grams);
    setCal(String(macros.cal));
    setP(String(macros.p));
    setG(String(macros.g));
    setL(String(macros.l));
  };

  const handleQtyChange = (val) => {
    setQty(val);
    if (food100g && !manualMacros) {
      const grams = parseFloat(val) || 100;
      const macros = calcMacros(food100g, grams);
      setCal(String(macros.cal));
      setP(String(macros.p));
      setG(String(macros.g));
      setL(String(macros.l));
    }
  };

  const fv = v => parseFloat(v) || 0;
  const canSave = name.trim().length > 0;

  return (
    <div className={`px-4 py-3 ${accent.bg} border-l-2 ${accent.border} space-y-2`}>
      {/* Nom + suggestions */}
      <div className="relative">
        <input
          value={name}
          onChange={e => handleNameChange(e.target.value)}
          placeholder="Nom de l'aliment..."
          className={`w-full bg-white/10 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 ${accent.ring} placeholder-white/30`}
        />
        {suggestions.length > 0 && (
          <div className="absolute top-full left-0 right-0 bg-slate-900 border border-white/20 rounded-lg mt-1 z-10 overflow-hidden shadow-xl">
            {suggestions.map(food => (
              <button key={food.name} onClick={() => selectFood(food)}
                className={`w-full text-left px-3 py-2 ${accent.suggestion} transition-colors`}>
                <div className="text-white text-sm font-medium">{food.name}</div>
                <div className="text-white/40 text-[10px]">{food.cal} kcal · P{food.p} · G{food.g} · L{food.l} (pour 100g)</div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Grammage */}
      <div className="flex items-center gap-2">
        <span className="text-white/50 text-[11px]">Quantité :</span>
        <input value={qty} onChange={e => handleQtyChange(e.target.value)}
          placeholder="ex: 150 g"
          className={`flex-1 bg-white/10 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 ${accent.ring}`}
        />
        {food100g && !manualMacros && (
          <span className="text-white/40 text-[10px]">auto ✓</span>
        )}
      </div>

      {/* Macros */}
      <div className="grid grid-cols-4 gap-1.5">
        {[['cal','kcal',cal,setCal,'bg-orange-900/30'],['p','P (g)',p,setP,'bg-emerald-900/30'],['g','G (g)',g,setG,'bg-blue-900/30'],['l','L (g)',l,setL,'bg-pink-900/30']].map(([key,ph,val,setter,bg]) => (
          <div key={key} className={`${bg} rounded-lg p-2 text-center`}>
            <div className="text-white/40 text-[9px] mb-1">{ph}</div>
            <input value={val} onFocus={e=>e.target.select()}
              onChange={e=>{setter(e.target.value); setManualMacros(true); setFood100g(null);}}
              inputMode="decimal" type="text"
              className="w-full bg-transparent text-white text-sm font-bold text-center focus:outline-none"
            />
          </div>
        ))}
      </div>
      {food100g && (
        <p className="text-white/30 text-[10px] text-center">
          Macros calculées automatiquement depuis la base de données
        </p>
      )}

      <div className="flex gap-2">
        <button onClick={() => canSave && onSave({ name, qty, cal:fv(cal), p:fv(p), g:fv(g), l:fv(l) })}
          disabled={!canSave}
          className={`flex-1 py-2 rounded-lg ${accent.btn} text-white text-sm font-bold disabled:opacity-40 transition-colors`}>
          {label}
        </button>
        <button onClick={onCancel} className="px-4 py-2 rounded-lg bg-white/10 text-white/60 text-sm hover:bg-white/20 transition-colors">
          Annuler
        </button>
      </div>
    </div>
  );
};

const EditItemForm = ({ item, onSave, onCancel }) => (
  <AdminFoodInput
    initialName={item.name} initialQty={item.qty}
    initialCal={item.cal} initialP={item.p} initialG={item.g} initialL={item.l}
    accentColor="blue" onSave={onSave} onCancel={onCancel} label="✓ Valider"
  />
);

const AddItemForm = ({ onAdd, onCancel }) => (
  <AdminFoodInput
    accentColor="emerald" onSave={onAdd} onCancel={onCancel} label="+ Ajouter"
  />
);






// ===== REAL-TIME BARCODE SCANNER =====
const RealtimeScanner = ({ mealId, mealName, initialStream, onAdd, onClose }) => {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const controlsRef = useRef(null);
  const readerRef = useRef(null);
  const [phase, setPhase] = useState(initialStream ? 'live' : 'start');
  useEffect(() => {
    if (initialStream) {
      streamRef.current = initialStream;
    }
  }, []); // start|live|found|notfound|error|manual
  const [product, setProduct] = useState(null);
  const [grams, setGrams] = useState(100);
  const [errMsg, setErrMsg] = useState('');
  const [manual, setManual] = useState({ name:'', qty:'100 g', cal:'', p:'', g:'', l:'' });
  const trackRef = useRef(null);
  const [torchOn, setTorchOn] = useState(false);
  const [torchAvail, setTorchAvail] = useState(false);

  const stop = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    void stopScannerControls(controlsRef.current);
    controlsRef.current = null;
    if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
    streamRef.current = null;
  };

  // Decodage du code-barre 1D via ZXing (gere l'attach + play + boucle, iOS inclus)
  useEffect(() => {
    if (phase !== 'live') return;
    const video = videoRef.current;
    if (!video) { console.log('no video ref'); return; }
    if (!streamRef.current) { console.log('no stream'); return; }

    let cancelled = false;
    if (!readerRef.current) readerRef.current = buildBarcodeReader();

    // Mise au point continue + detection torche (best effort, ignore si non supporte)
    const track = streamRef.current.getVideoTracks ? streamRef.current.getVideoTracks()[0] : null;
    trackRef.current = track || null;
    if (track) {
      try {
        const caps = track.getCapabilities ? track.getCapabilities() : {};
        if (caps.torch) setTorchAvail(true);
        if (caps.focusMode && caps.focusMode.includes && caps.focusMode.includes('continuous')) {
          track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(()=>{});
        }
      } catch(e){}
    }

    readerRef.current
      .decodeFromStream(streamRef.current, video, (result, err) => {
        if (cancelled || !result) return; // pas de code sur cette image = normal
        const text = result.getText();
        stop();
        fetchProduct(text);
      })
      .then(controls => {
        if (cancelled) return stopScannerControls(controls);
        controlsRef.current = controls;
      })
      .catch(e => {
        setErrMsg('Lecture video impossible : ' + (e && e.message ? e.message : e));
        setPhase('error');
      });

    return () => {
      cancelled = true;
      void stopScannerControls(controlsRef.current);
      controlsRef.current = null;
    };
  }, [phase]);

  const toggleTorch = async () => {
    const track = trackRef.current;
    if (!track) return;
    try { await track.applyConstraints({ advanced: [{ torch: !torchOn }] }); setTorchOn(v => !v); } catch(e){}
  };

  const startScan = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrMsg("Caméra non supportée sur cet appareil ou navigateur.");
      setPhase('error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }
      });
      streamRef.current = stream;
      setPhase('live'); // video element now renders → useEffect attaches stream
    } catch(e) {
      setErrMsg(e.name === "NotAllowedError" ? "Permission camera refusee. Reglages iPhone Safari Camera Autoriser" : "Camera indisponible: " + e.message);
      setPhase('error');
    }
  };

  const fetchProduct = async (barcode) => {
    setPhase('loading');
    try {
      const res = await fetch(`https://world.openfoodfacts.org/api/v0/product/${barcode}.json`);
      const data = await res.json();
      if (data.status !== 1 || !data.product) { setPhase('notfound'); return; }
      const pr = data.product; const n = pr.nutriments || {};
      setProduct({
        name: pr.product_name_fr || pr.product_name || 'Produit',
        brand: pr.brands || '',
        image: pr.image_front_small_url || null,
        cal: Math.round(n['energy-kcal_100g'] || 0),
        p:   Math.round((n['proteins_100g'] || 0) * 10) / 10,
        g:   Math.round((n['carbohydrates_100g'] || 0) * 10) / 10,
        l:   Math.round((n['fat_100g'] || 0) * 10) / 10,
      });
      setPhase('found');
    } catch { setPhase('notfound'); }
  };

  const doAdd = () => {
    const f = grams / 100;
    onAdd({ name: product.name, qty: `${grams} g`,
      cal: Math.round(product.cal*f*10)/10, p: Math.round(product.p*f*10)/10,
      g: Math.round(product.g*f*10)/10, l: Math.round(product.l*f*10)/10 });
  };
  const fv = v => parseFloat(v) || 0;

  return (
    <div className="fixed inset-0 z-[999] bg-black flex flex-col" style={{paddingTop:'env(safe-area-inset-top)'}}>
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 bg-black/80">
        <div>
          <p className="text-white font-bold text-base">Scanner un produit</p>
          <p className="text-white/40 text-xs">→ {mealName}</p>
        </div>
        <button onClick={() => { stop(); onClose(); }}
          className="w-10 h-10 rounded-full bg-white/20 text-white font-bold text-lg flex items-center justify-center">✕</button>
      </div>

      {/* VIDEO — toujours dans le DOM */}
      <div style={{
        display: phase === 'live' || phase === 'loading' ? 'flex' : 'none',
        flex: 1,
        position: 'relative',
        background: '#000',
        overflow: 'hidden',
        minHeight: 0
      }}>
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          style={{
            position: 'absolute',
            top: 0, left: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            background: '#000'
          }}
        />
        <canvas ref={canvasRef} style={{display:'none'}}/>
        {/* Viseur */}
        <div style={{position:'absolute',inset:0,display:'flex',alignItems:'center',justifyContent:'center',pointerEvents:'none'}}>
          <div style={{position:'relative',width:'70%',maxWidth:280,height:180}}>
            <div style={{position:'absolute',inset:0,border:'1px solid rgba(255,255,255,0.2)',borderRadius:12}}/>
            {/* Coins du viseur */}
            <div style={{position:'absolute',top:0,left:0,width:32,height:32,borderTop:'3px solid #a78bfa',borderLeft:'3px solid #a78bfa',borderRadius:'8px 0 0 0'}}/>
            <div style={{position:'absolute',top:0,right:0,width:32,height:32,borderTop:'3px solid #a78bfa',borderRight:'3px solid #a78bfa',borderRadius:'0 8px 0 0'}}/>
            <div style={{position:'absolute',bottom:0,left:0,width:32,height:32,borderBottom:'3px solid #a78bfa',borderLeft:'3px solid #a78bfa',borderRadius:'0 0 0 8px'}}/>
            <div style={{position:'absolute',bottom:0,right:0,width:32,height:32,borderBottom:'3px solid #a78bfa',borderRight:'3px solid #a78bfa',borderRadius:'0 0 8px 0'}}/>
            {/* Ligne de scan animée */}
            <div style={{position:'absolute',left:4,right:4,height:2,background:'linear-gradient(90deg,transparent,#a78bfa,transparent)',animation:'scanline 2s linear infinite',top:'50%'}}/>
          </div>
        </div>
        <style>{`@keyframes scanline { 0%{top:10%} 50%{top:90%} 100%{top:10%} }`}</style>
        {phase === 'loading' && (
          <div style={{position:'absolute',inset:0,background:'rgba(0,0,0,0.7)',display:'flex',alignItems:'center',justifyContent:'center'}}>
            <p style={{color:'white',fontWeight:700}}>⏳ Recherche du produit...</p>
          </div>
        )}
        {torchAvail && (
          <button onClick={toggleTorch} style={{position:'absolute',top:8,right:8,background:torchOn?'#a78bfa':'rgba(0,0,0,0.65)',color:'#fff',border:'none',borderRadius:999,padding:'8px 14px',fontSize:13,fontWeight:700,cursor:'pointer',zIndex:6}}>
            {torchOn ? '🔦 ON' : '🔦 Torche'}
          </button>
        )}
        <div style={{position:'absolute',bottom:32,left:0,right:0,textAlign:'center'}}>
          <span style={{background:'rgba(0,0,0,0.6)',color:'rgba(255,255,255,0.8)',padding:'8px 20px',borderRadius:999,fontSize:13,fontWeight:600}}>
            Code-barre bien a plat, ~10-15 cm
          </span>
        </div>
      </div>

      {/* Canvas hors-écran pour états non-live */}
      {phase !== 'live' && phase !== 'loading' && <canvas ref={canvasRef} style={{display:'none'}}/>}

      {/* START - should not appear if initialStream provided */}
      {phase === 'start' && (
        <div style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',padding:32,gap:24}}>
          <div style={{width:120,height:120,borderRadius:'50%',background:'rgba(167,139,250,0.1)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:52}}>📷</div>
          <p style={{color:'white',fontWeight:700,fontSize:20,textAlign:'center'}}>Chargement de la caméra...</p>
          <button onClick={() => setPhase('manual')}
            style={{color:'rgba(255,255,255,0.4)',background:'none',border:'none',fontSize:14,cursor:'pointer',textDecoration:'underline'}}>
            Saisir manuellement
          </button>
        </div>
      )}

      {/* ERROR */}
      {phase === 'error' && (
        <div style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',padding:32,gap:20}}>
          <div style={{fontSize:52}}>⚠️</div>
          <p style={{color:'white',fontWeight:700,fontSize:18,textAlign:'center'}}>Accès caméra impossible</p>
          <p style={{color:'rgba(255,255,255,0.5)',fontSize:13,textAlign:'center',whiteSpace:'pre-line'}}>{errMsg}</p>
          <button onClick={() => setPhase('manual')}
            style={{width:'100%',padding:16,background:'rgba(255,255,255,0.1)',border:'none',borderRadius:14,color:'white',fontWeight:700,fontSize:15,cursor:'pointer'}}>
            ✏️ Saisir manuellement
          </button>
        </div>
      )}

      {/* NOT FOUND */}
      {phase === 'notfound' && (
        <div style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',padding:32,gap:20}}>
          <div style={{fontSize:52}}>🔍</div>
          <p style={{color:'white',fontWeight:700,fontSize:18}}>Produit non trouvé</p>
          <p style={{color:'rgba(255,255,255,0.4)',fontSize:13,textAlign:'center'}}>Ce produit n'est pas dans la base de données</p>
          <button onClick={() => { setPhase('start'); }} style={{width:'100%',padding:16,background:'linear-gradient(135deg,#7c3aed,#2563eb)',border:'none',borderRadius:14,color:'white',fontWeight:700,fontSize:15,cursor:'pointer'}}>
            📷 Rescanner
          </button>
          <button onClick={() => setPhase('manual')} style={{width:'100%',padding:16,background:'rgba(255,255,255,0.1)',border:'none',borderRadius:14,color:'white',fontWeight:700,fontSize:15,cursor:'pointer'}}>
            ✏️ Saisir manuellement
          </button>
        </div>
      )}

      {/* FOUND */}
      {phase === 'found' && product && (
        <div style={{flex:1,padding:20,display:'flex',flexDirection:'column',gap:16,overflowY:'auto'}}>
          <div style={{display:'flex',alignItems:'center',gap:16,background:'rgba(255,255,255,0.08)',borderRadius:16,padding:16}}>
            {product.image && <img src={product.image} alt="" style={{width:72,height:72,objectFit:'contain',borderRadius:12,background:'white',padding:4,flexShrink:0}}/>}
            <div style={{flex:1,minWidth:0}}>
              <p style={{color:'white',fontWeight:700,fontSize:15,lineHeight:1.3}}>{product.name}</p>
              {product.brand && <p style={{color:'rgba(255,255,255,0.4)',fontSize:12,marginTop:2}}>{product.brand}</p>}
              <div style={{display:'flex',gap:6,marginTop:8,flexWrap:'wrap'}}>
                {[{l:'kcal',v:product.cal,c:'#f97316'},{l:'P',v:`${product.p}g`,c:'#34d399'},{l:'G',v:`${product.g}g`,c:'#60a5fa'},{l:'L',v:`${product.l}g`,c:'#f472b6'}].map(({l,v,c})=>(
                  <span key={l} style={{background:c+'22',color:c,padding:'2px 8px',borderRadius:999,fontSize:11,fontWeight:700}}>{l}: {v}</span>
                ))}
              </div>
            </div>
          </div>
          <div style={{display:'flex',alignItems:'center',gap:12,background:'rgba(255,255,255,0.08)',borderRadius:14,padding:'12px 16px'}}>
            <span style={{color:'rgba(255,255,255,0.6)',fontSize:13,fontWeight:600}}>Grammage :</span>
            <input type="text" inputMode="decimal" value={grams} onFocus={e=>e.target.select()}
              onChange={e=>setGrams(parseFloat(e.target.value)||100)}
              style={{width:64,textAlign:'center',fontWeight:700,background:'rgba(255,255,255,0.15)',border:'1px solid rgba(255,255,255,0.2)',borderRadius:10,padding:'6px',color:'white',fontSize:15,outline:'none'}}/>
            <span style={{color:'rgba(255,255,255,0.4)',fontSize:13}}>g</span>
            <span style={{flex:1,textAlign:'right',color:'#fb923c',fontWeight:700,fontSize:14}}>→ {Math.round(product.cal*grams/100)} kcal</span>
          </div>
          <button onClick={doAdd} style={{width:'100%',padding:18,background:'linear-gradient(135deg,#7c3aed,#2563eb)',border:'none',borderRadius:16,color:'white',fontWeight:700,fontSize:17,cursor:'pointer'}}>
            ✓ Ajouter à {mealName}
          </button>
          <button onClick={()=>setPhase('start')} style={{color:'rgba(255,255,255,0.3)',background:'none',border:'none',fontSize:13,cursor:'pointer',textDecoration:'underline'}}>
            Scanner un autre produit
          </button>
        </div>
      )}

      {/* MANUAL */}
      {phase === 'manual' && (
        <div style={{flex:1,padding:20,display:'flex',flexDirection:'column',gap:12,overflowY:'auto'}}>
          <p style={{color:'white',fontWeight:700,fontSize:16}}>✏️ Saisie manuelle</p>
          <input value={manual.name} onChange={e=>setManual(d=>({...d,name:e.target.value}))} placeholder="Nom du produit"
            style={{background:'rgba(255,255,255,0.08)',border:'1px solid rgba(255,255,255,0.15)',borderRadius:12,padding:'12px 16px',color:'white',fontSize:14,outline:'none',width:'100%'}}/>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
            {[['qty','Quantité (ex: 100 g)','text'],['cal','Calories (kcal)','decimal'],['p','Protéines (g)','decimal'],['g','Glucides (g)','decimal'],['l','Lipides (g)','decimal']].map(([k,ph,mode])=>(
              <input key={k} value={manual[k]} onFocus={e=>e.target.select()} onChange={e=>setManual(d=>({...d,[k]:e.target.value}))}
                placeholder={ph} inputMode={mode}
                style={{gridColumn:k==='qty'?'span 2':'span 1',background:'rgba(255,255,255,0.08)',border:'1px solid rgba(255,255,255,0.15)',borderRadius:12,padding:'10px 14px',color:'white',fontSize:13,outline:'none'}}/>
            ))}
          </div>
          <button onClick={()=>{if(!manual.name)return;onAdd({name:manual.name,qty:manual.qty,cal:fv(manual.cal),p:fv(manual.p),g:fv(manual.g),l:fv(manual.l)});}}
            disabled={!manual.name}
            style={{width:'100%',padding:16,background:'linear-gradient(135deg,#7c3aed,#2563eb)',border:'none',borderRadius:14,color:'white',fontWeight:700,fontSize:16,cursor:'pointer',opacity:manual.name?1:0.4}}>
            ✓ Ajouter à {mealName}
          </button>
        </div>
      )}
    </div>
  );
};


// ===== BOTTOM NAV =====
const BottomNav = ({ active, onChange }) => {
  const items = [
    { id: 'journal', Icon: NotebookPen, label: 'Journal' },
    { id: 'plan', Icon: UtensilsCrossed, label: 'Plan' },
    { id: 'semaine', Icon: CalendarDays, label: 'Batch' },
    { id: 'recettes', Icon: ChefHat, label: 'Recettes' },
    { id: 'suivi', Icon: TrendingUp, label: 'Suivi' },
    { id: 'mesures', Icon: Ruler, label: 'Mesures' },
    { id: 'settings', Icon: Settings, label: 'Réglages' },
  ];
  return (
    <nav className="fixed inset-x-0 bottom-0 z-50 px-3" style={{ paddingBottom: 'max(10px, env(safe-area-inset-bottom))' }} aria-label="Navigation principale">
      <div className="mx-auto flex max-w-lg items-stretch justify-around rounded-[26px] border border-white/10 bg-[rgba(12,16,22,0.78)] px-1 py-1.5 shadow-[0_20px_50px_rgba(0,0,0,0.6)] backdrop-blur-2xl">
        {items.map(({ id, Icon, label }) => {
          const on = active === id;
          return (
            <button key={id} data-tour={`nav-${id}`} onClick={() => onChange(id)} aria-current={on ? 'page' : undefined}
              className={`relative flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 transition-colors ${on ? 'text-[#eef3f8]' : 'text-[#7d8998]'}`}
            >
              <Icon size={21} strokeWidth={on ? 2.2 : 1.8} className={on ? 'text-[#5cffc8] drop-shadow-[0_0_8px_rgba(92,255,200,0.85)]' : ''} />
              <span className={`text-[10px] leading-none ${on ? 'font-semibold' : 'font-medium'}`}>{label}</span>
              {on && <span className="absolute bottom-0.5 h-1 w-1 rounded-full bg-[#5cffc8] shadow-[0_0_8px_#5cffc8]" />}
            </button>
          );
        })}
      </div>
    </nav>
  );
};

// État d'un repas du jour (pour le Plan) : fait, pas pris, en cours ou à faire.
function mealProgress(liveMeal, status, realQty, baseMeal) {
  const items = liveMeal?.items || [];
  const targetCal = (baseMeal?.items || []).filter(item => !item.aiAdded && !item.suppl).reduce((sum, item) => sum + (Number(item.cal) || 0), 0);
  let eatenCal = 0;
  let done = 0;
  let skipped = 0;
  for (const item of items) {
    const key = `${liveMeal.id}-${item.id}`;
    if (status[key] === 'done') {
      done += 1;
      const planned = parseGrams(item.qty);
      const real = realQty?.[key];
      const ratio = real !== undefined && planned > 0 ? real / planned : 1;
      eatenCal += (Number(item.cal) || 0) * ratio;
    } else if (status[key] === 'skip') skipped += 1;
  }
  const handled = done + skipped;
  const state = items.length && handled === items.length ? (done > 0 ? 'done' : 'skip') : handled > 0 ? 'partial' : 'todo';
  return { state, eatenCal, targetCal };
}

// ===== PLAN ALIMENTAIRE VIEW =====
// ===== MA SEMAINE (planif + liste de courses) =====
const WeekView = ({ currentProfile, currentModeId, preferences, weekStorageKey, onHelp, defaultModeForDay }) => {
  const modes = MODES_BY_PROFILE[currentProfile] || [];
  const planForMode = modeId => (USERS[`${currentProfile}-${modeId}`]?.plan || []).map(m => ({ ...m, items: m.items.filter(i => !i.aiAdded) }));
  return (
    <div className="space-y-4">
      <div className="px-1 pb-1 pt-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-stone-500">Planifie ta semaine</p>
            <h2 className="mt-1 font-display text-[26px] font-semibold leading-tight text-stone-900">Batch cooking</h2>
          </div>
          {onHelp && <button type="button" data-tour="batch-help" onClick={onHelp} aria-label="Pépine m’explique Batch cooking" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-600"><HelpCircle size={20} /></button>}
        </div>
        <p className="mt-1 text-sm text-stone-500">Prévois tes repas, ta liste de courses se fait toute seule.</p>
      </div>
      <WeekPlanner storageKey={weekStorageKey} modes={modes} defaultModeId={currentModeId} defaultModeForDay={defaultModeForDay} planForMode={planForMode} preferences={preferences} foodDb={ALIMENTS_DB} />
    </div>
  );
};

// Raccourci bien visible vers « Ma semaine ».
const PlanWeekButton = ({ onOpen }) => (
  <button type="button" onClick={onOpen} data-tour="plan-week" className="flex w-full items-center gap-3 rounded-3xl bg-gradient-to-r from-emerald-400 to-cyan-400 p-4 text-left text-stone-950 shadow-[0_12px_30px_rgba(16,185,129,0.25)] active:scale-[0.99]">
    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-stone-950/10"><CalendarDays size={24} /></span>
    <span className="min-w-0 flex-1">
      <span className="block text-base font-extrabold">Batch cooking · planifier ma semaine</span>
      <span className="block text-xs font-semibold text-stone-900/70">7 jours de repas en un tap + ta liste de courses</span>
    </span>
    <ChevronRight size={22} className="shrink-0" />
  </button>
);

const PlanAlimView = ({ currentProfile, currentModeId, preferences, onUseRecipe, questionnaire, livePlan = [], liveStatus = {}, liveRealQty = {}, consumed, target, remaining, onMealState, weekStorageKey, onOpenWeek, planReasons, complementCard, onEditReasons }) => {
  const viewSwitch = onOpenWeek ? <PlanWeekButton onOpen={onOpenWeek} /> : null;
  return <PlanTodayView {...{ currentProfile, currentModeId, preferences, onUseRecipe, questionnaire, livePlan, liveStatus, liveRealQty, consumed, target, remaining, onMealState, weekStorageKey, viewSwitch, planReasons, complementCard, onEditReasons }} />;
};

const PlanTodayView = ({ currentProfile, currentModeId, preferences, onUseRecipe, questionnaire, livePlan = [], liveStatus = {}, liveRealQty = {}, consumed, target, remaining, onMealState, weekStorageKey, viewSwitch, planReasons, complementCard, onEditReasons }) => {
  const modes = MODES_BY_PROFILE[currentProfile] || [];
  const [selMode, setSelMode] = useState(currentModeId && modes.some(m => m.id === currentModeId) ? currentModeId : (modes[0]?.id || ''));
  const accentGradient = BASE_PROFILE[currentProfile]?.accentGradient || 'from-violet-500 to-indigo-500';
  const userId = `${currentProfile}-${selMode}`;
  const user = USERS[userId];
  const plan = user ? user.plan.map(m => ({ ...m, items: m.items.filter(i => !i.aiAdded) })) : [];
  const totals = planTotals(plan.filter(m => !m.conditional));
  const dayKey = localDateKey();
  const canUse = onUseRecipe && selMode === currentModeId;
  const avoidLists = useMemo(() => featuredAvoidLists(plan, { preferences, dateKey: dayKey }), [userId, preferences, dayKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // Plats prévus aujourd'hui dans « Ma semaine » : ils passent en tête.
  const plannedToday = useMemo(() => (weekStorageKey ? plannedForDay(weekStorageKey, dayKey, plan, selMode, currentModeId) : {}), [weekStorageKey, dayKey, userId, currentModeId]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="space-y-4 pb-28">
      <div className="px-1 pb-1 pt-2">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-stone-500">Ton plan du jour</p>
        <h2 className="mt-1 font-display text-[26px] font-semibold leading-tight text-stone-900">{BASE_PROFILE[currentProfile]?.name ? `Le menu de ${BASE_PROFILE[currentProfile].name}` : 'Plan alimentaire'}</h2>
        <p className="mt-1 text-sm text-stone-500">Des plats calés sur tes besoins, qui changent chaque jour.</p>
      </div>
      {viewSwitch}
      {complementCard}
      <PlanReasons reasons={planReasons} onEdit={onEditReasons} />
      {modes.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {modes.map(m => (
            <button key={m.id} onClick={() => setSelMode(m.id)}
              className={`min-h-11 flex-shrink-0 px-4 py-2.5 rounded-xl text-sm font-bold transition-all ${selMode === m.id ? 'bg-stone-900 text-white shadow-sm' : 'bg-white border border-stone-200 text-stone-600'}`}
            >{m.label}</button>
          ))}
        </div>
      )}
      {canUse && consumed ? <DaySummaryBar consumed={consumed} target={target} remaining={remaining} /> : <MacroSummary values={totals} />}
      {plan.length === 0
        ? <p className="rounded-2xl bg-white p-6 text-center text-sm text-slate-500">Aucun plan pour ce mode.</p>
        : plan.map(meal => <PlanMealCard key={`${selMode}-${meal.id}`} meal={meal} preferences={preferences} dateKey={dayKey} avoid={avoidLists[meal.id]} planned={plannedToday[meal.id]} onUseRecipe={canUse ? onUseRecipe : null} progress={canUse ? mealProgress(livePlan.find(row => row.id === meal.id), liveStatus, liveRealQty, meal) : null} onMealState={canUse && onMealState ? state => onMealState(meal.id, state) : null} />)}
      <SupplementsCard questionnaire={questionnaire} />
      <p className="px-2 text-center text-[11px] text-stone-400">Légumes, herbes et épices à volonté. Quantités : viandes et poissons crus, féculents cuits.</p>
    </div>
  );
};

// ===== SUIVI VIEW =====
const SuiviView = ({ profileId, suiviData, onUpdateSuivi, adherence, adherenceLoading }) => {
  const MONTHS = ['Jan','Fév','Mar','Avr','Mai','Jun','Jul','Aoû','Sep','Oct','Nov','Déc'];
  const DAYS_H = ['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'];
  const todayD = new Date();
  const [viewYear, setViewYear] = useState(todayD.getFullYear());
  const [viewMonth, setViewMonth] = useState(todayD.getMonth());
  const [selDay, setSelDay] = useState(null);
  const [form, setForm] = useState({ cal:'', diet:null, training:null, noteDiet:'', noteTrain:'' });
  const pData = suiviData[profileId] || {};
  const dateKey = d => `${viewYear}-${String(viewMonth+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
  const dayColor = e => {
    if (!e) return null;
    const {diet:d,training:t} = e;
    if (d==='ok'&&t==='ok') return 'bg-green-50 border-green-300 text-green-700';
    if (d==='ecart'&&t==='ok') return 'bg-orange-50 border-orange-300 text-orange-700';
    if (d==='ok') return 'bg-yellow-50 border-yellow-300 text-yellow-700';
    return 'bg-red-50 border-red-300 text-red-700';
  };
  const mPrefix = `${viewYear}-${String(viewMonth+1).padStart(2,'0')}`;
  const mEntries = Object.entries(pData).filter(([k])=>k.startsWith(mPrefix)).map(([,v])=>v);
  const stats = mEntries.reduce((a,e)=>{ if(e.diet==='ok')a.do++;if(e.diet==='ecart')a.de++;if(e.training==='ok')a.to++;if(e.training==='ecart')a.te++;if(e.cal&&!isNaN(+e.cal)){a.cs+=+e.cal;a.cc++;} return a; },{do:0,de:0,to:0,te:0,cs:0,cc:0});
  const dInM = new Date(viewYear,viewMonth+1,0).getDate();
  const startDow = (new Date(viewYear,viewMonth,1).getDay()+6)%7;
  const openDay = d => { const e=pData[dateKey(d)]||{}; setForm({cal:e.cal||'',calJournal:e.calJournal||0,calBrulees:e.calBrulees||'',diet:e.diet||null,training:e.training||null,noteDiet:e.noteDiet||'',noteTrain:e.noteTrain||''}); setSelDay(d); };
  const saveDay = () => { onUpdateSuivi(profileId, dateKey(selDay), {...form}); setSelDay(null); };
  const prevM = () => viewMonth===0?(setViewYear(y=>y-1),setViewMonth(11)):setViewMonth(m=>m-1);
  const nextM = () => viewMonth===11?(setViewYear(y=>y+1),setViewMonth(0)):setViewMonth(m=>m+1);
  return (
    <div className="space-y-3 pb-28">
      <div className="px-1 pt-2">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-stone-500">Ton suivi</p>
        <h2 className="mt-1 font-display text-[26px] font-semibold leading-tight text-stone-900">Tes progrès</h2>
      </div>
      <AdherencePanel history={adherence} loading={adherenceLoading} />
      <p className="px-1 pt-2 text-[11px] font-bold uppercase tracking-[0.16em] text-stone-500">Calendrier</p>
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {MONTHS.map((m,i) => {
          const hasData = Object.keys(pData).some(k=>k.startsWith(`${viewYear}-${String(i+1).padStart(2,'0')}`));
          return <button key={m} onClick={()=>setViewMonth(i)} className={`flex-shrink-0 w-12 h-11 rounded-xl text-xs font-bold transition-all ${i===viewMonth?'bg-violet-500 text-white shadow-sm':hasData?'bg-amber-100 text-amber-700':'bg-slate-100 text-slate-400'}`}>{m}</button>;
        })}
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {[{l:'Diet OK',v:stats.do,cls:'bg-green-50 text-green-700'},{l:'Écarts',v:stats.de,cls:'bg-orange-50 text-orange-700'},{l:'Train OK',v:stats.to,cls:'bg-blue-50 text-blue-700'},{l:'Train KO',v:stats.te,cls:'bg-red-50 text-red-700'},{l:'Moy kcal',v:stats.cc?Math.round(stats.cs/stats.cc):'—',cls:'bg-purple-50 text-purple-700'}].map(({l,v,cls}) => (
          <div key={l} className={`${cls} rounded-xl p-2 text-center`}><div className="text-sm font-bold">{v}</div><div className="text-[8px] font-semibold mt-0.5">{l}</div></div>
        ))}
      </div>
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
          <button onClick={prevM} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-600 text-lg">‹</button>
          <div className="text-center"><div className="font-bold text-slate-800">{MONTHS[viewMonth]} {viewYear}</div><div className="text-[10px] text-slate-400">{mEntries.length} jours enregistrés</div></div>
          <button onClick={nextM} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-600 text-lg">›</button>
        </div>
        <div className="grid grid-cols-7">{DAYS_H.map(d=><div key={d} className="text-center text-[9px] font-bold text-slate-400 py-2">{d}</div>)}</div>
        <div className="grid grid-cols-7 gap-px bg-slate-100">
          {Array(startDow).fill(null).map((_,i)=><div key={`e${i}`} className="bg-white min-h-[54px]" />)}
          {Array.from({length:dInM},(_,i)=>i+1).map(d => {
            const key=dateKey(d); const e=pData[key]; const isToday=d===todayD.getDate()&&viewMonth===todayD.getMonth()&&viewYear===todayD.getFullYear(); const dc=dayColor(e);
            return (
              <button key={d} onClick={()=>openDay(d)} className={`bg-white min-h-[54px] p-1 flex flex-col items-center transition-colors hover:bg-slate-50 ${isToday?'ring-2 ring-violet-400 ring-inset':''}`}>
                <span className={`text-[11px] font-bold mb-0.5 ${isToday?'text-violet-600':'text-slate-700'}`}>{d}</span>
                {e?(<div className={`w-full rounded-md border px-0.5 py-0.5 ${dc} text-center`}><div className="text-[8px] font-bold leading-none">D{e.diet==='ok'?'✓':e.diet==='ecart'?'✗':'·'} T{e.training==='ok'?'✓':e.training==='ecart'?'✗':'·'}</div>{(e.calJournal||e.cal)&&<div className="text-[8px] font-bold leading-none mt-0.5">{e.calJournal||e.cal}</div>}</div>):(<span className="text-slate-200 text-sm">+</span>)}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex flex-wrap gap-2 justify-center">
        {[{l:'Diet ✓ + Train ✓',c:'bg-green-100 border-green-300'},{l:'Diet ✗ + Train ✓',c:'bg-orange-100 border-orange-300'},{l:'Diet ✓ + Train ✗',c:'bg-yellow-100 border-yellow-300'},{l:'Diet ✗ + Train ✗',c:'bg-red-100 border-red-300'}].map(({l,c})=>(
          <div key={l} className="flex items-center gap-1"><div className={`w-3 h-3 rounded border ${c}`}/><span className="text-[9px] text-slate-500">{l}</span></div>
        ))}
      </div>
      {selDay !== null && (
        <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.5)',zIndex:50,display:'flex',alignItems:'center',justifyContent:'center',padding:'0 16px'}} onClick={()=>setSelDay(null)}>
          <div style={{background:'white',borderRadius:16,width:'100%',maxWidth:400}} onClick={e=>e.stopPropagation()}>
            {/* Header */}
            <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'12px 16px',borderBottom:'1px solid #f1f5f9'}}>
              <span style={{fontWeight:700,color:'#1e293b',fontSize:14}}>📅 {String(selDay).padStart(2,'0')}/{String(viewMonth+1).padStart(2,'0')}/{viewYear}</span>
              <div style={{display:'flex',gap:8}}>
                <button onClick={saveDay} style={{padding:'6px 14px',background:'#7c3aed',border:'none',borderRadius:10,color:'white',fontWeight:700,fontSize:13,cursor:'pointer'}}>✓ Sauver</button>
                <button onClick={()=>setSelDay(null)} style={{width:28,height:28,background:'#f1f5f9',border:'none',borderRadius:8,cursor:'pointer',fontWeight:700,color:'#64748b'}}>✕</button>
              </div>
            </div>
            {/* Body */}
            <div style={{padding:'12px 16px',display:'flex',flexDirection:'column',gap:10}}>
              {/* Kcal journal */}
              {form.calJournal > 0 && (
                <div style={{background:'#f0fdf4',border:'1px solid #bbf7d0',borderRadius:10,padding:'8px 12px',display:'flex',alignItems:'center',gap:8}}>
                  <span style={{fontSize:18}}>🍽️</span>
                  <div>
                    <div style={{fontSize:10,fontWeight:700,color:'#16a34a',textTransform:'uppercase',letterSpacing:'0.05em'}}>Consommées (journal)</div>
                    <div style={{fontSize:18,fontWeight:800,color:'#15803d'}}>{form.calJournal} kcal</div>
                  </div>
                </div>
              )}
              {/* Kcal dépensées */}
              <div>
                <label style={{fontSize:10,fontWeight:700,color:'#94a3b8',textTransform:'uppercase',letterSpacing:'0.05em',display:'block',marginBottom:4}}>🔥 Kcal dépensées</label>
                <input type="text" inputMode="decimal" value={form.calBrulees||''} onFocus={e=>e.target.select()} onChange={e=>setForm(f=>({...f,calBrulees:e.target.value}))} placeholder="ex: 450" style={{width:'100%',padding:'10px 12px',background:'#fff7ed',border:'1px solid #fed7aa',borderRadius:10,fontSize:14,outline:'none',boxSizing:'border-box'}}/>
              </div>
              {/* Net */}
              {form.calJournal > 0 && form.calBrulees && (
                <div style={{background:'#eff6ff',border:'1px solid #bfdbfe',borderRadius:10,padding:'8px 12px',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                  <span style={{fontSize:13,fontWeight:600,color:'#2563eb'}}>⚡ Net journalier</span>
                  <span style={{fontWeight:800,fontSize:15,color:(form.calJournal-(+(form.calBrulees||0)))<0?'#dc2626':'#1d4ed8'}}>{Math.round(form.calJournal-(+(form.calBrulees||0)))} kcal</span>
                </div>
              )}
              {/* Diet + Training */}
              {[{k:'diet',l:'🥗 Diet'},{k:'training',l:'💪 Training'}].map(({k,l})=>(
                <div key={k}>
                  <label style={{fontSize:10,fontWeight:700,color:'#94a3b8',textTransform:'uppercase',letterSpacing:'0.05em',display:'block',marginBottom:4}}>{l}</label>
                  <div style={{display:'flex',gap:6}}>
                    {[['ok','✓ OK','#22c55e'],['ecart','✗ Écart','#f59e0b'],[null,'— Neutre','#94a3b8']].map(([v,lb,bg])=>(
                      <button key={String(v)} onClick={()=>setForm(f=>({...f,[k]:v}))} style={{flex:1,padding:'8px 0',background:form[k]===v?bg:'#f1f5f9',border:'none',borderRadius:10,color:form[k]===v?'white':'#64748b',fontWeight:700,fontSize:12,cursor:'pointer',transition:'all 0.15s'}}>{lb}</button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ===== MESURES VIEW =====
const MESURE_FIELDS = [
  { key:'poids', label:'Poids', unit:'kg', good:'decrease' },
  { key:'bicepsD', label:'Biceps D', unit:'cm', good:'any' },
  { key:'bicepsG', label:'Biceps G', unit:'cm', good:'any' },
  { key:'poitrine', label:'Poitrine', unit:'cm', good:'decrease' },
  { key:'nombril', label:'Nombril', unit:'cm', good:'decrease' },
  { key:'fesses', label:'Fesses', unit:'cm', good:'decrease' },
  { key:'cuisseD', label:'Cuisse D', unit:'cm', good:'decrease' },
  { key:'cuisseG', label:'Cuisse G', unit:'cm', good:'decrease' },
];
const parseMeasurementNumber = value => Number(String(value ?? '').trim().replace(',', '.'));
const normalizeMeasurementValue = value => {
  if (String(value ?? '').trim() === '') return '';
  const parsed = parseMeasurementNumber(value);
  return Number.isFinite(parsed) ? parsed : value;
};
const MesuresView = ({ profileId, mesuresData, onUpdateMesures, captureRequest, onMeasurementCaptured, progressReport }) => {
  const entries = [...(mesuresData[profileId]||[])].sort((a,b)=>new Date(a.date)-new Date(b.date));
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState({ date: localDateKey() });
  const [formError, setFormError] = useState('');
  const first = entries[0]; const last = entries[entries.length-1];
  const openAdd = () => { setFormError(''); setEditId(null); setForm({ date:localDateKey(), ...Object.fromEntries(MESURE_FIELDS.map(f=>[f.key,''])) }); setShowForm(true); };
  const openEdit = e => { setFormError(''); setEditId(e.id); setForm({...e}); setShowForm(true); };
  useEffect(() => {
    if (!captureRequest?.id) return;
    setFormError('');
    setEditId(null);
    setForm({ date:captureRequest.dateKey || localDateKey(), ...Object.fromEntries(MESURE_FIELDS.map(f=>[f.key,''])) });
    setShowForm(true);
  }, [captureRequest]);
  const save = () => {
    if(!form.date) return;
    const weight = parseMeasurementNumber(form.poids);
    const hasWeight = String(form.poids ?? '').trim() !== '';
    if ((captureRequest && !editId && !hasWeight) || (hasWeight && (!Number.isFinite(weight) || weight <= 20 || weight >= 350))) {
      setFormError('Indique un poids valide pour terminer cette pesée.');
      return;
    }
    const normalizedForm = {
      ...form,
      ...Object.fromEntries(MESURE_FIELDS.map(field => [field.key, normalizeMeasurementValue(form[field.key])])),
      id: editId || `m-${Date.now()}`,
    };
    onUpdateMesures(profileId, editId?'edit':'add', normalizedForm);
    if (captureRequest && !editId) onMeasurementCaptured?.();
    setShowForm(false);
  };
  const del = id => { if(window.confirm('Supprimer cette entrée ?')) onUpdateMesures(profileId,'delete',id); };
  const fmtDate = d => { try { return new Date(d+'T12:00:00').toLocaleDateString('fr-CH',{day:'2-digit',month:'2-digit',year:'numeric'}); } catch { return d; } };
  return (
    <div className="space-y-4 pb-28">
      <div className="text-center pt-2">
        <h2 className="text-lg font-bold text-slate-800">Mensurations</h2>
        {first&&last&&entries.length>1&&<p className="text-[11px] text-slate-400">Depuis le {fmtDate(first.date)}</p>}
      </div>
      {progressReport && !progressReport.available && (
        <div className="rounded-2xl border border-indigo-100 bg-indigo-50 p-4 text-indigo-950">
          <p className="text-sm font-black">📊 Rapport de progression en préparation</p>
          <p className="mt-1 text-xs leading-relaxed">Le rapport complet sera disponible au début de la phase 3, après les 8 semaines d’observation et au moins 9 pesées réparties sur 5 semaines.</p>
          <p className="mt-2 text-xs font-bold text-indigo-700">{progressReport.measurementCount}/9 pesées exploitables · {progressReport.spanDays}/35 jours couverts</p>
        </div>
      )}
      {progressReport?.available && (
        <div className="rounded-3xl border border-indigo-200 bg-gradient-to-br from-indigo-50 to-violet-50 p-4 text-slate-800 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div><p className="text-sm font-black text-indigo-950">📊 Rapport de progression</p><p className="mt-1 text-xs leading-relaxed text-indigo-900">{progressReport.summary}</p></div>
            <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[9px] font-black text-indigo-700">Analyse automatique</span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-white p-2 text-center"><p className="text-[9px] font-bold uppercase text-slate-400">Départ</p><p className="text-sm font-black text-slate-800">{progressReport.firstAverage} kg</p></div>
            <div className="rounded-xl bg-white p-2 text-center"><p className="text-[9px] font-bold uppercase text-slate-400">Actuel</p><p className="text-sm font-black text-slate-800">{progressReport.lastAverage} kg</p></div>
            <div className="rounded-xl bg-white p-2 text-center"><p className="text-[9px] font-bold uppercase text-slate-400">/ semaine</p><p className="text-sm font-black text-slate-800">{progressReport.percentPerWeek > 0 ? '+' : ''}{progressReport.percentPerWeek}%</p></div>
          </div>
          <div className="mt-3 space-y-2">
            {progressReport.findings.map((finding, index) => (
              <div key={`${finding.title}-${index}`} className={`rounded-xl border p-3 ${finding.level === 'success' ? 'border-emerald-200 bg-emerald-50' : finding.level === 'warning' ? 'border-amber-200 bg-amber-50' : 'border-blue-200 bg-blue-50'}`}>
                <p className="text-xs font-black">{finding.level === 'success' ? '✓' : finding.level === 'warning' ? '⚠️' : 'ℹ️'} {finding.title}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600">{finding.text}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[10px] leading-relaxed text-slate-500">Ce rapport repère des tendances et des pistes à vérifier à partir des données saisies. Il ne pose pas de diagnostic et n’affirme jamais une cause médicale.</p>
        </div>
      )}
      {first&&last&&entries.length>1&&(
        <div className="grid grid-cols-2 gap-3">
          {[{key:'poids',label:'Poids',bg:'from-blue-50 to-indigo-50',border:'border-blue-100',c:'text-blue-700',unit:'kg'},{key:'poitrine',label:'Poitrine',bg:'from-purple-50 to-pink-50',border:'border-purple-100',c:'text-purple-700',unit:'cm'},{key:'nombril',label:'Nombril',bg:'from-emerald-50 to-teal-50',border:'border-emerald-100',c:'text-emerald-700',unit:'cm'},{key:'fesses',label:'Fesses',bg:'from-amber-50 to-orange-50',border:'border-amber-100',c:'text-amber-700',unit:'cm'}].map(({key,label,bg,border,c,unit}) => {
            const fv=parseMeasurementNumber(first[key]); const lv=parseMeasurementNumber(last[key]); const delta=(fv&&lv)?lv-fv:null;
            return (
              <div key={key} className={`bg-gradient-to-br ${bg} border ${border} rounded-2xl p-3`}>
                <div className={`text-[9px] font-bold uppercase tracking-wider ${c} opacity-60 mb-1`}>{label}</div>
                <div className={`text-sm font-bold ${c}`}>{first[key]?`${first[key]} → ${last[key]}`:'—'} <span className="text-[10px] opacity-50">{unit}</span></div>
                {delta!==null&&Math.abs(delta)>0.001&&<div className={`text-[11px] font-bold mt-0.5 ${delta<0?'text-green-600':'text-red-500'}`}>{delta>0?'+':''}{delta.toFixed(1)} {unit}</div>}
              </div>
            );
          })}
        </div>
      )}
      <button onClick={openAdd} className="w-full py-3 rounded-2xl bg-gradient-to-r from-violet-500 to-indigo-500 text-white font-bold shadow-sm hover:opacity-90 transition-opacity">＋ Ajouter un bilan</button>
      {[...entries].reverse().map((entry, idx, arr) => {
        const prev = arr[idx+1];
        return (
          <div key={entry.id} className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 bg-slate-50/80 border-b border-slate-100">
              <span className="font-bold text-slate-800">{fmtDate(entry.date)}</span>
              <div className="flex gap-1.5">
                <button onClick={()=>openEdit(entry)} className="w-7 h-7 flex items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-500 text-sm">✏️</button>
                <button onClick={()=>del(entry.id)} className="w-7 h-7 flex items-center justify-center rounded-lg bg-red-50 hover:bg-red-100 text-red-400 font-bold text-sm">✕</button>
              </div>
            </div>
            <div className="grid grid-cols-4 divide-x divide-y divide-slate-100">
              {MESURE_FIELDS.map(field => {
                const val=entry[field.key]; const prevVal=prev?.[field.key];
                const currentValue=parseMeasurementNumber(val); const previousValue=parseMeasurementNumber(prevVal);
                const delta=(val&&prevVal&&Number.isFinite(currentValue)&&Number.isFinite(previousValue))?currentValue-previousValue:null;
                const isGood=delta!==null?(field.good==='decrease'?delta<0:true):null;
                return (
                  <div key={field.key} className="p-2 text-center">
                    <div className="text-[9px] text-slate-400 font-medium">{field.label}</div>
                    <div className="text-sm font-bold text-slate-800">{val||<span className="text-slate-300">—</span>}{val&&<span className="text-[9px] text-slate-400 ml-0.5">{field.unit}</span>}</div>
                    {delta!==null&&Math.abs(delta)>0.001&&<div className={`text-[9px] font-bold ${isGood?'text-green-500':'text-red-500'}`}>{delta>0?'+':''}{delta.toFixed(1)}</div>}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
      {entries.length===0&&(<div className="text-center py-16 text-slate-400"><div className="text-5xl mb-4">📏</div><div className="font-bold text-slate-500">Aucune mesure enregistrée</div><div className="text-sm mt-2">Commence le suivi dès aujourd'hui</div></div>)}
      {showForm&&(
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end" onClick={()=>setShowForm(false)}>
          <div className="bg-white rounded-t-3xl w-full max-h-[90vh] overflow-y-auto p-6" onClick={e=>e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-slate-800 text-lg">{editId?'Modifier le bilan':'Nouveau bilan'}</h3>
              <button onClick={()=>setShowForm(false)} className="w-8 h-8 flex items-center justify-center rounded-lg bg-slate-100 text-slate-600 font-bold">✕</button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Date</label>
                <input type="date" value={form.date} onChange={e=>setForm(f=>({...f,date:e.target.value}))} className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-violet-300"/>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {MESURE_FIELDS.map(field=>(
                  <div key={field.key}>
                    <label className="text-[11px] font-medium text-slate-500 block mb-1">{field.label} ({field.unit})</label>
                    <input type="text" inputMode="decimal" autoFocus={field.key==='poids' && !editId} value={form[field.key]||''} onFocus={e=>e.target.select()} onChange={e=>{ setFormError(''); setForm(f=>({...f,[field.key]:e.target.value})); }} placeholder={field.key==='poids'?'ex. 82,4':'90'} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-violet-300 text-base text-slate-800"/>
                  </div>
                ))}
              </div>
              {formError && <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{formError}</p>}
              <button onClick={save} className="w-full py-3.5 rounded-xl bg-violet-500 text-white font-bold hover:bg-violet-600 transition-colors">{editId?'Enregistrer les modifications':'Ajouter le bilan'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};


// Le changement de profil conserve le dernier mode utilisé.
// via lastModeByProfile pour reprendre où on en était.
const UserSwitcher = ({ currentProfile, onSelect, profiles = PROFILES }) => (
  <div className="flex gap-2 mb-2 bg-white rounded-2xl shadow-sm border border-slate-200 p-1.5">
    {profiles.map(profileId => {
      const base = BASE_PROFILE[profileId];
      const isActive = currentProfile === profileId;
      return (
        <button
          key={profileId}
          onClick={() => onSelect(profileId)}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl font-semibold text-sm transition-all ${
            isActive
              ? `bg-gradient-to-r ${base.accentGradient} text-white shadow-sm`
              : 'text-slate-500 active:bg-slate-100'
          }`}
        >
          <span className="text-lg">{base.avatar}</span>
          <span>{base.name}</span>
        </button>
      );
    })}
  </div>
);

// Switcher de MODE (Standard/Hard/Easy/Cheat) — affiche les modes du profil actif
// avec un highlight sur le mode courant. Chaque mode garde son état isolé.
const ModeSwitcher = ({ currentProfile, currentMode, onSelect }) => {
  const modes = MODES_BY_PROFILE[currentProfile] || [];
  // Si 4+ modes, on serre pour tenir sur mobile en une ligne
  const isDense = modes.length >= 4;
  return (
    <div className="flex gap-1 mb-3 bg-white rounded-full shadow-sm border border-stone-200 p-1">
      {modes.map(m => {
        const isActive = m.id === currentMode;
        return (
          <button
            key={m.id}
            onClick={() => onSelect(m.id)}
            title={m.desc}
            className={`min-h-10 flex-1 min-w-0 flex items-center justify-center gap-0.5 sm:gap-1 ${isDense ? 'py-1.5 px-0.5 sm:px-1' : 'py-1.5 px-2'} rounded-full font-semibold ${isDense ? 'text-[10px] sm:text-sm' : 'text-xs sm:text-sm'} transition-all whitespace-nowrap ${
              isActive
                ? 'bg-stone-900 text-white shadow-sm'
                : 'text-stone-500 active:bg-stone-100'
            }`}
          >
            <span className="truncate">{m.emoji && m.id === 'cycle' ? `${m.emoji} ` : ''}{m.label}</span>
          </button>
        );
      })}
    </div>
  );
};

// ===== STORAGE POLYFILL =====
// window.storage existe dans les artifacts Claude mais pas sur GitHub Pages.
// Ce wrapper utilise localStorage comme fallback.
const storage = window.storage || {
  get: async (key) => {
    try {
      const val = localStorage.getItem(`coach-nutrition:${key}`);
      return val !== null ? { value: val } : null;
    } catch { return null; }
  },
  set: async (key, value) => {
    try { localStorage.setItem(`coach-nutrition:${key}`, value); } catch {}
    return { key, value };
  },
  delete: async (key) => {
    try { localStorage.removeItem(`coach-nutrition:${key}`); } catch {}
    return { key, deleted: true };
  },
};

// ===== APP =====

export default function App({ session, accountProfileId, nutritionProfile, accessContext, previewMode = false, onExitPreview, onProfileUpdate }) {
  registerNutritionProfile(nutritionProfile);
  const allowedUserIds = Object.keys(USERS).filter(uid => USERS[uid].profileId === accountProfileId);
  const accountDefaultUserId = `${accountProfileId}-${DEFAULT_MODE_BY_PROFILE[accountProfileId]}`;
  const [currentUserId, setCurrentUserId] = useState(accountDefaultUserId);
  // Une notification peut ouvrir directement un onglet (ex. ?section=mesures).
  const [activeSection, setActiveSection] = useState(() => {
    try {
      const wanted = new URLSearchParams(window.location.search).get('section');
      return ['journal', 'plan', 'semaine', 'recettes', 'suivi', 'mesures', 'settings'].includes(wanted) ? wanted : 'journal';
    } catch { return 'journal'; }
  });
  const [showAdmin, setShowAdmin] = useState(false);
  const [scannerTarget, setScannerTarget] = useState(null); // {mealId, mealName, stream}
  const [suiviData, setSuiviData] = useState({});
  const [mesuresData, setMesuresData] = useState({});
  const [measurementCaptureRequest, setMeasurementCaptureRequest] = useState(null);
  // Map du dernier mode utilisé par profil pour préserver la sélection au switch profil
  const [lastModeByProfile, setLastModeByProfile] = useState(DEFAULT_MODE_BY_PROFILE);
  const [usersData, setUsersData] = useState(() => {
    const out = {};
    for (const uid of Object.keys(USERS)) {
      out[uid] = { plan: deepClone(USERS[uid].plan), status: {}, insight: null, collapsed: {}, changesSinceAnalysis: 0, realQty: {} };
    }
    return out;
  });
  const [storageReady, setStorageReady] = useState(previewMode);
  const [cloudReady, setCloudReady] = useState(previewMode);
  const [syncState, setSyncState] = useState(previewMode ? 'preview' : 'loading');
  const cloudApplyingRef = useRef(false);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [insightLoading, setInsightLoading] = useState(false);
  const aiCredits = useAiCredits(!previewMode);
  const [creditsModal, setCreditsModal] = useState(null); // null | 'manual' | 'no_credits'
  const [insightError, setInsightError] = useState(null);
  const [chatInput, setChatInput] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceError, setVoiceError] = useState(null);
  const recognitionRef = useRef(null);
  const [tab, setTab] = useState('bilan');
  const [tourOpen, setTourOpen] = useState(() => !previewMode && Boolean(session) && !hasSeenTour(session));
  // Visite « Batch cooking » : s'ouvre seule à la première visite de l'onglet, puis via le « ? ».
  const [batchTourOpen, setBatchTourOpen] = useState(false);
  // Complément « hormones, cycle et énergie » (membres existants, ou pour modifier ses réponses).
  const [complementOpen, setComplementOpen] = useState(false);
  const [goalReviewOpen, setGoalReviewOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const ownProfile = !previewMode && nutritionProfile?.profile_id === accountProfileId;
  const showComplementCard = ownProfile && Boolean(onProfileUpdate) && needsHormoneComplement(nutritionProfile);
  const cycleQuestionnaire = ownProfile && tracksCycle(nutritionProfile?.questionnaire_json) ? nutritionProfile.questionnaire_json : null;
  const [journeyOpen, setJourneyOpen] = useState(false);
  const [remindersPrompt, setRemindersPrompt] = useState(() => !previewMode && !remindersPromptDismissed());
  const [journeyHidden, setJourneyHidden] = useState(() => { try { return localStorage.getItem(HIDE_JOURNEY_KEY) === '1'; } catch { return false; } });
  const [rateLimitedUntil, setRateLimitedUntil] = useState(0);
  const [signingOut, setSigningOut] = useState(false);
  const [foodFavorites, setFoodFavorites] = useState([]);
  const [pendingModeId, setPendingModeId] = useState(null);
  const [pendingAiHealthRequest, setPendingAiHealthRequest] = useState(null);
  const lastAiRequestRef = useRef(null);
  const [aiHealthDecision, setAiHealthDecision] = useState(() => {
    const stored = nutritionProfile?.questionnaire_json?.aiHealthContextConsent;
    return stored === true ? 'granted' : stored === false ? 'declined' : 'unasked';
  });

  // Hash ref par user virtuel
  const lastAnalyzedHashRef = useRef(Object.fromEntries(Object.keys(USERS).map(uid => [uid, null])));

  const user = USERS[currentUserId] || USERS[DEFAULT_UID];
  const currentProfile = user.profileId;
  const currentMode = user.modeId;
  const emptyUser = { plan: [], status: {}, insight: null, collapsed: {}, changesSinceAnalysis: 0, realQty: {} };
  // Journée passée en cours de complétion (null = aujourd'hui).
  // { dateKey, uid, data, loading, dirty } — n'affecte jamais l'état du jour.
  const [pastDay, setPastDay] = useState(null);
  const pastDayActive = Boolean(pastDay && pastDay.uid === currentUserId && pastDay.data);
  const userData = pastDayActive
    ? pastDay.data
    : (usersData[currentUserId] || usersData[DEFAULT_UID] || emptyUser);
  const plan = userData.plan;
  const status = userData.status;
  const insight = userData.insight;
  const collapsed = userData.collapsed;
  const changesSinceAnalysis = userData.changesSinceAnalysis;
  const realQty = userData.realQty || {};
  const calibrationForJourney = nutritionProfile ? {
    ...(nutritionProfile.calibration_json || {}),
    updatedAt: nutritionProfile.updated_at,
  } : null;
  const prospectPhase = calibrationForJourney ? getProspectPhase(calibrationForJourney, currentTime) : null;
  const weighInAction = calibrationForJourney
    ? getWeighInAction(calibrationForJourney, mesuresData[currentProfile] || [], currentTime)
    : null;
  const progressReport = calibrationForJourney ? getProgressReport({
    calibration: calibrationForJourney,
    goal: nutritionProfile?.questionnaire_json?.goal,
    measurements: mesuresData[currentProfile] || [],
    dailyEntries: suiviData[currentProfile] || {},
    now: currentTime,
  }) : null;
  const weighInReminder = calibrationForJourney ? getWeighInReminder(calibrationForJourney, currentTime) : null;
  const reminderAcknowledged = Boolean(weighInReminder
    && suiviData[currentProfile]?.[today()]?.weighInReminderDate === weighInReminder.dateKey);
  const questionnaire = nutritionProfile?.questionnaire_json || {};
  const relevantHealthContext = hasRelevantHealthContext(questionnaire);
  const healthAdvisory = nutritionProfile?.calibration_json?.healthAdvisory || getHealthAdvisory(questionnaire);

  const updateUserData = (userId, updates) => {
    if (pastDayActive && userId === currentUserId) {
      setPastDay(prev => {
        if (!prev?.data) return prev;
        const patch = typeof updates === 'function' ? updates(prev.data) : updates;
        return { ...prev, data: { ...prev.data, ...patch }, dirty: true };
      });
      return;
    }
    setUsersData(prev => ({
      ...prev,
      [userId]: { ...prev[userId], ...(typeof updates === 'function' ? updates(prev[userId]) : updates) }
    }));
  };

  const handleSignOut = async () => {
    if (previewMode) {
      onExitPreview?.();
      return;
    }
    try {
      setSigningOut(true);
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    } catch (error) {
      reportAppError(error, { area: 'auth', operation: 'sign_out' });
    } finally {
      setSigningOut(false);
    }
  };

  const speechRecognitionClass = typeof window !== 'undefined'
    ? (window.SpeechRecognition || window.webkitSpeechRecognition)
    : null;
  const voiceInputSupported = Boolean(speechRecognitionClass);
  const voiceOutputSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const toggleVoiceInput = () => {
    setVoiceError(null);
    if (!voiceInputSupported) {
      setVoiceError('Dictée directe indisponible. Utilise le micro du clavier de ton téléphone.');
      return;
    }
    if (isListening) {
      recognitionRef.current?.stop();
      return;
    }

    const recognition = new speechRecognitionClass();
    recognition.lang = 'fr-FR';
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    const initialText = chatInput.trim();

    recognition.onstart = () => setIsListening(true);
    recognition.onresult = (event) => {
      let transcript = '';
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        transcript += event.results[index][0]?.transcript || '';
      }
      setChatInput([initialText, transcript.trim()].filter(Boolean).join(' '));
    };
    recognition.onerror = (event) => {
      const messages = {
        'not-allowed': 'Autorise le microphone dans les réglages du navigateur.',
        'no-speech': 'Je n’ai rien entendu. Rapproche-toi du micro et réessaie.',
        'audio-capture': 'Le microphone est indisponible sur cet appareil.',
      };
      setVoiceError(messages[event.error] || 'La dictée a été interrompue. Réessaie.');
    };
    recognition.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
    };
    recognitionRef.current = recognition;
    recognition.start();
  };

  const toggleInsightSpeech = () => {
    if (!voiceOutputSupported || !insight) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    const observations = (insight.observations || [])
      .map(item => `${item.title || ''}. ${item.description || ''}`)
      .join(' ');
    const text = [insight.headline, insight.summary, observations].filter(Boolean).join('. ');
    if (!text) return;
    const utterance = new SpeechSynthesisUtterance(text.slice(0, 1600));
    utterance.lang = 'fr-FR';
    utterance.rate = 0.95;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  };

  useEffect(() => () => {
    recognitionRef.current?.abort?.();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
  }, []);

  useEffect(() => {
    if (!session?.user?.id) return;
    loadFoodFavorites(session.user.id)
      .then(setFoodFavorites)
      .catch(error => reportAppError(error, { area: 'favorites', operation: 'load' }));
  }, [session?.user?.id]);

  const handleSaveFavorite = async (entry) => {
    try {
      if (previewMode) {
        const saved = { ...entry, id: `preview-favorite-${Date.now()}` };
        setFoodFavorites(previous => [saved, ...previous.filter(item => item.name !== saved.name)]);
        return;
      }
      const saved = await saveFoodFavorite(session.user.id, entry);
      setFoodFavorites(previous => [saved, ...previous.filter(item => item.id !== saved.id && item.name !== saved.name)]);
    } catch (error) {
      reportAppError(error, { area: 'favorites', operation: 'save' });
    }
  };

  const handleDeleteFavorite = async (favoriteId) => {
    try {
      if (previewMode) {
        setFoodFavorites(previous => previous.filter(item => item.id !== favoriteId));
        return;
      }
      await deleteFoodFavorite(session.user.id, favoriteId);
      setFoodFavorites(previous => previous.filter(item => item.id !== favoriteId));
    } catch (error) {
      reportAppError(error, { area: 'favorites', operation: 'delete' });
    }
  };

  // Tick + reset minuit
  useEffect(() => {
    const tick = async () => {
      const now = new Date();
      setCurrentTime(now);
      if (previewMode) return;
      try {
        const dateRes = await storage.get('current-date');
        if (dateRes?.value && dateRes.value !== today()) await resetAllUsers(true);
      } catch {}
    };
    const interval = setInterval(tick, 30000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewMode]);

  // Load initial
  useEffect(() => {
    if (previewMode) {
      const loaded = {};
      for (const uid of allowedUserIds) {
        loaded[uid] = { plan: deepClone(USERS[uid].plan), status: {}, insight: null, collapsed: {}, changesSinceAnalysis: 0, realQty: {} };
      }
      setUsersData(loaded);
      setCurrentUserId(accountDefaultUserId);
      setStorageReady(true);
      setCloudReady(true);
      setSyncState('preview');
      return;
    }
    (async () => {
      try {
        const dateRes = await storage.get('current-date');
        if (dateRes?.value !== today()) {
          await storage.set('current-date', today());
          for (const uid of allowedUserIds) {
            await storage.set(`plan-${uid}`, JSON.stringify(USERS[uid].plan));
            await storage.set(`status-${uid}`, JSON.stringify({}));
            await storage.set(`insight-${uid}`, JSON.stringify(null));
          }
        } else {
          const loaded = {};
          for (const uid of allowedUserIds) {
            const freshPlan = deepClone(USERS[uid].plan);
            let p = freshPlan;
            let s = {};
            let i = null;
            try { const r = await storage.get(`plan-${uid}`); if (r?.value) p = JSON.parse(r.value); } catch {}
            try { const r = await storage.get(`status-${uid}`); if (r?.value) s = JSON.parse(r.value); } catch {}
            try { const r = await storage.get(`insight-${uid}`); if (r?.value && r.value !== 'null') i = JSON.parse(r.value); } catch {}
            let rq = {};
            try { const r = await storage.get(`realQty-${uid}`); if (r?.value) rq = JSON.parse(r.value); } catch {}
            // Migration : réinjecte les propriétés swappable depuis le plan frais (code)
            // au cas où le localStorage aurait un plan plus ancien sans ces props
            p = p.map((meal, mi) => ({
              ...meal,
              items: meal.items.map((item, ii) => {
                const fresh = freshPlan[mi]?.items[ii];
                if (fresh && fresh.id === item.id && fresh.swappable && !item.swappable) {
                  return { ...item, swappable: fresh.swappable };
                }
                return item;
              })
            }));
            loaded[uid] = { plan: p, status: s, insight: i, collapsed: {}, changesSinceAnalysis: 0, realQty: rq };
          }
          setUsersData(loaded);
        }
        try {
          const cu = await storage.get('current-user');
          if (cu?.value && allowedUserIds.includes(cu.value)) setCurrentUserId(cu.value);
          else setCurrentUserId(accountDefaultUserId);
        } catch { setCurrentUserId(accountDefaultUserId); }
        try {
          const lm = await storage.get('last-mode-by-profile');
          if (lm?.value) {
            const parsed = JSON.parse(lm.value);
            // Valider que les modes existent toujours
            const validated = { ...DEFAULT_MODE_BY_PROFILE };
            for (const p of [accountProfileId]) {
              if (parsed[p] && MODES_BY_PROFILE[p].some(m => m.id === parsed[p])) {
                validated[p] = parsed[p];
              }
            }
            setLastModeByProfile(validated);
          }
        } catch {}
      } catch (error) { reportAppError(error, { area: 'storage', operation: 'initial_load' }); }
      finally { setStorageReady(true); }
    })();
  }, [accountDefaultUserId, accountProfileId, previewMode]);

  // Persist
  useEffect(() => { if (storageReady && !previewMode) storage.set('current-user', currentUserId).catch(() => {}); }, [currentUserId, storageReady, previewMode]);
  useEffect(() => { if (storageReady && !previewMode) storage.set('last-mode-by-profile', JSON.stringify(lastModeByProfile)).catch(() => {}); }, [lastModeByProfile, storageReady, previewMode]);
  useEffect(() => {
    if (!storageReady || previewMode) return;
    for (const uid of allowedUserIds) {
      if (!usersData[uid]) continue;
      storage.set(`plan-${uid}`, JSON.stringify(usersData[uid].plan)).catch(() => {});
      storage.set(`status-${uid}`, JSON.stringify(usersData[uid].status)).catch(() => {});
      storage.set(`realQty-${uid}`, JSON.stringify(usersData[uid].realQty || {})).catch(() => {});
      if (usersData[uid].insight) {
        storage.set(`insight-${uid}`, JSON.stringify(usersData[uid].insight)).catch(() => {});
      }
    }
  }, [usersData, storageReady, previewMode]);

  // Charge d'abord Supabase. S'il n'existe encore aucune ligne distante,
  // l'état local déjà présent sera envoyé par les effets de synchronisation.
  useEffect(() => {
    if (!storageReady || !session?.user?.id) return;
    let cancelled = false;
    (async () => {
      try {
        setSyncState('loading');
        const snapshot = await loadCloudSnapshot({
          userId: session.user.id,
          profileId: accountProfileId,
          dateKey: today(),
        });
        if (cancelled) return;
        cloudApplyingRef.current = true;

        if (snapshot.daily.length) {
          setUsersData(prev => {
            const next = { ...prev };
            for (const row of snapshot.daily) {
              const uid = `${row.profile_id}-${row.mode_id}`;
              if (!allowedUserIds.includes(uid)) continue;
              next[uid] = {
                ...next[uid],
                plan: row.plan_json,
                status: row.status_json || {},
                insight: row.insight_json || null,
                realQty: row.real_qty_json || {},
                collapsed: row.collapsed_json || {},
                changesSinceAnalysis: row.changes_since_analysis || 0,
              };
            }
            return next;
          });
        }

        const preferredMode = snapshot.preferences?.current_mode_id;
        if (preferredMode && MODES_BY_PROFILE[accountProfileId].some(mode => mode.id === preferredMode)) {
          setCurrentUserId(`${accountProfileId}-${preferredMode}`);
          setLastModeByProfile(prev => ({
            ...prev,
            ...(snapshot.preferences?.last_mode_by_profile_json || {}),
            [accountProfileId]: preferredMode,
          }));
        }

        if (snapshot.tracking.length) {
          const trackingByDate = {};
          let latestMeasurements = [];
          for (const row of snapshot.tracking) {
            trackingByDate[row.date_key] = row.entry_json || {};
            if (Array.isArray(row.measurements_json) && row.measurements_json.length) {
              latestMeasurements = row.measurements_json;
            }
          }
          setSuiviData(prev => ({ ...prev, [accountProfileId]: trackingByDate }));
          if (latestMeasurements.length) {
            setMesuresData(prev => ({ ...prev, [accountProfileId]: latestMeasurements }));
          }
        }

        cloudApplyingRef.current = false;
        setCloudReady(true);
        setSyncState('synced');
      } catch (error) {
        reportAppError(error, { area: 'sync', operation: 'cloud_load' });
        setCloudReady(true);
        setSyncState('offline');
        cloudApplyingRef.current = false;
      }
    })();
    return () => { cancelled = true; };
  }, [storageReady, session?.user?.id, accountProfileId]);

  useEffect(() => {
    if (!cloudReady || cloudApplyingRef.current || !session?.user?.id) return;
    setSyncState('saving');
    const timer = setTimeout(async () => {
      try {
        await saveDailyStates({
          userId: session.user.id,
          dateKey: today(),
          rows: allowedUserIds.filter(uid => usersData[uid]).map(uid => ({
            profileId: USERS[uid].profileId,
            modeId: USERS[uid].modeId,
            ...usersData[uid],
          })),
        });
        setSyncState('synced');
      } catch (error) {
        reportAppError(error, { area: 'sync', operation: 'daily_save' });
        setSyncState('offline');
      }
    }, 900);
    return () => clearTimeout(timer);
  }, [usersData, cloudReady, session?.user?.id, accountProfileId]);

  // Migration transparente des changements de mode effectués avec l'ancienne
  // version, qui ne conservait que les macros agrégées. Les états du mode source
  // existent encore dans Supabase : on peut donc recocher les aliments identiques
  // dans le mode actuel sans modifier le total déjà consommé.
  useEffect(() => {
    if (!cloudReady || cloudApplyingRef.current) return;
    const destinationData = usersData[currentUserId];
    const legacyCarryover = destinationData?.realQty?.__modeCarryover;
    if (!legacyCarryover?.fromModeId || legacyCarryover.migrationVersion === 2) return;

    const sourceUserId = `${USERS[currentUserId]?.profileId}-${legacyCarryover.fromModeId}`;
    const sourceData = usersData[sourceUserId];
    if (!sourceData?.plan) return;

    const normalizeLabel = value => String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
    const nextPlan = deepClone(destinationData.plan);
    const nextStatus = { ...(destinationData.status || {}) };
    const nextRealQty = { ...(destinationData.realQty || {}) };
    const usedDestinationItems = new Set(
      Object.entries(nextStatus).filter(([, state]) => state === 'done').map(([key]) => key)
    );
    const matchedDestinationMacros = { cal: 0, p: 0, g: 0, l: 0 };

    sourceData.plan.forEach(sourceMeal => sourceMeal.items.forEach(sourceItem => {
      const sourceKey = `${sourceMeal.id}-${sourceItem.id}`;
      if (sourceData.status?.[sourceKey] !== 'done' || sourceItem.suppl) return;
      const foodName = normalizeLabel(sourceItem.name);
      const mealName = normalizeLabel(sourceMeal.name);
      const candidates = [];
      nextPlan.forEach(destinationMeal => destinationMeal.items.forEach(destinationItem => {
        const destinationKey = `${destinationMeal.id}-${destinationItem.id}`;
        if (destinationItem.suppl || usedDestinationItems.has(destinationKey)) return;
        if (normalizeLabel(destinationItem.name) !== foodName) return;
        candidates.push({
          destinationMeal,
          destinationItem,
          destinationKey,
          sameMeal: normalizeLabel(destinationMeal.name) === mealName,
        });
      }));
      let match = candidates.find(candidate => candidate.sameMeal) || candidates[0];

      // Si l'aliment a été remplacé (ex. compote -> miel), son id de ligne reste
      // identique : on reproduit ce remplacement dans le mode d'arrivée.
      if (!match && !sourceItem.aiAdded && !sourceItem.manualAdded) {
        const destinationMeal = nextPlan.find(meal => logicalModeId(meal.id) === logicalModeId(sourceMeal.id))
          || nextPlan.find(meal => normalizeLabel(meal.name) === mealName);
        const destinationItem = destinationMeal?.items.find(item => logicalModeId(item.id) === logicalModeId(sourceItem.id) && !item.suppl);
        if (destinationMeal && destinationItem) {
          const destinationKey = `${destinationMeal.id}-${destinationItem.id}`;
          if (!usedDestinationItems.has(destinationKey)) {
            Object.assign(destinationItem, deepClone(sourceItem), { id: destinationItem.id });
            match = { destinationMeal, destinationItem, destinationKey, sameMeal: true };
          }
        }
      }

      // Un ajout hors plan n'existe forcément pas dans l'autre mode. On l'ajoute
      // au même repas comme consommation reportée, sans changer la cible du plan.
      if (!match) {
        const destinationMeal = nextPlan.find(meal => meal.id === sourceMeal.id)
          || nextPlan.find(meal => normalizeLabel(meal.name) === mealName);
        if (destinationMeal) {
          const destinationItem = {
            ...deepClone(sourceItem),
            id: `carryover-${sourceMeal.id}-${sourceItem.id}`,
            aiAdded: true,
            carriedFromMode: legacyCarryover.fromModeId,
          };
          destinationMeal.items.push(destinationItem);
          match = {
            destinationMeal,
            destinationItem,
            destinationKey: `${destinationMeal.id}-${destinationItem.id}`,
            sameMeal: true,
          };
        }
      }
      if (!match) return;

      usedDestinationItems.add(match.destinationKey);
      nextStatus[match.destinationKey] = 'done';
      const sourcePlannedGrams = parseGrams(sourceItem.qty);
      const sourceRealGrams = sourceData.realQty?.[sourceKey];
      const consumedGrams = sourceRealGrams !== undefined ? Number(sourceRealGrams) : sourcePlannedGrams;
      const destinationPlannedGrams = parseGrams(match.destinationItem.qty);
      let destinationRatio = 1;
      if (Number.isFinite(consumedGrams) && consumedGrams > 0 && destinationPlannedGrams > 0) {
        nextRealQty[match.destinationKey] = consumedGrams;
        destinationRatio = consumedGrams / destinationPlannedGrams;
      }
      matchedDestinationMacros.cal += match.destinationItem.cal * destinationRatio;
      matchedDestinationMacros.p += match.destinationItem.p * destinationRatio;
      matchedDestinationMacros.g += match.destinationItem.g * destinationRatio;
      matchedDestinationMacros.l += match.destinationItem.l * destinationRatio;
    }));

    // Les aliments explicitement sautés restent sautés dans le mode d'arrivée.
    sourceData.plan.forEach(sourceMeal => sourceMeal.items.forEach(sourceItem => {
      const sourceKey = `${sourceMeal.id}-${sourceItem.id}`;
      if (sourceData.status?.[sourceKey] !== 'skip') return;
      const destinationMeal = nextPlan.find(meal => logicalModeId(meal.id) === logicalModeId(sourceMeal.id))
        || nextPlan.find(meal => normalizeLabel(meal.name) === normalizeLabel(sourceMeal.name));
      const destinationItem = destinationMeal?.items.find(item => logicalModeId(item.id) === logicalModeId(sourceItem.id))
        || destinationMeal?.items.find(item => normalizeLabel(item.name) === normalizeLabel(sourceItem.name));
      if (!destinationMeal || !destinationItem) return;
      const destinationKey = `${destinationMeal.id}-${destinationItem.id}`;
      if (!nextStatus[destinationKey]) nextStatus[destinationKey] = 'skip';
    }));

    const previousTotal = {
      cal: Number(legacyCarryover.cal) || 0,
      p: Number(legacyCarryover.p) || 0,
      g: Number(legacyCarryover.g) || 0,
      l: Number(legacyCarryover.l) || 0,
    };
    const migratedCount = usedDestinationItems.size - Object.values(destinationData.status || {}).filter(state => state === 'done').length;
    nextRealQty.__modeCarryover = {
      ...legacyCarryover,
      cal: previousTotal.cal - matchedDestinationMacros.cal,
      p: previousTotal.p - matchedDestinationMacros.p,
      g: previousTotal.g - matchedDestinationMacros.g,
      l: previousTotal.l - matchedDestinationMacros.l,
      totalCal: previousTotal.cal,
      totalP: previousTotal.p,
      totalG: previousTotal.g,
      totalL: previousTotal.l,
      matchedItems: Math.max(0, migratedCount),
      migrationVersion: 2,
      migratedAt: new Date().toISOString(),
    };
    updateUserData(currentUserId, prev => ({
      status: nextStatus,
      realQty: nextRealQty,
      changesSinceAnalysis: (prev.changesSinceAnalysis || 0) + 1,
    }));
    // Une seule tentative par mode chargé ; l'état migré est ensuite synchronisé.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloudReady, currentUserId]);

  useEffect(() => {
    if (!cloudReady || cloudApplyingRef.current || !session?.user?.id) return;
    const timer = setTimeout(() => {
      savePreferences({
        userId: session.user.id,
        profileId: accountProfileId,
        modeId: USERS[currentUserId]?.modeId || DEFAULT_MODE_BY_PROFILE[accountProfileId],
        lastModeByProfile,
      }).catch(error => reportAppError(error, { area: 'sync', operation: 'preferences_save' }));
    }, 500);
    return () => clearTimeout(timer);
  }, [currentUserId, lastModeByProfile, cloudReady, session?.user?.id, accountProfileId]);

  useEffect(() => {
    if (!cloudReady || cloudApplyingRef.current || !session?.user?.id) return;
    const timer = setTimeout(() => {
      saveTracking({
        userId: session.user.id,
        profileId: accountProfileId,
        suivi: suiviData[accountProfileId] || {},
        measurements: mesuresData[accountProfileId] || [],
      }).catch(error => reportAppError(error, { area: 'sync', operation: 'tracking_save' }));
    }, 900);
    return () => clearTimeout(timer);
  }, [suiviData, mesuresData, cloudReady, session?.user?.id, accountProfileId]);

  // Macros
  // ⚠️ La CIBLE = objectif FIXE du jour pour ce profil/mode.
  // On la calcule depuis le plan de RÉFÉRENCE (USERS), JAMAIS depuis le plan en cours :
  // ainsi un swap d'aliment, le grammage réel ou une adaptation IA ne déplacent plus l'objectif.
  const basePlan = (USERS[currentUserId] && USERS[currentUserId].plan) || plan;
  const target = basePlan.filter(m => !m.conditional).reduce((acc, m) => {
    m.items.forEach(i => {
      if (i.aiAdded) return; // exclut les items ajoutés par l'IA hors plan
      acc.cal += i.cal; acc.p += i.p; acc.g += i.g; acc.l += i.l;
    });
    return acc;
  }, { cal: 0, p: 0, g: 0, l: 0 });

  // Le CONSOMMÉ inclut TOUT ce qui est marqué done, avec le grammage réel si renseigné.
  const modeCarryover = realQty.__modeCarryover || null;
  const consumed = plan.reduce((acc, m) => {
    m.items.forEach(i => {
      if (status[`${m.id}-${i.id}`] === 'done') {
        const origGrams = parseGrams(i.qty);
        const realG = realQty[`${m.id}-${i.id}`];
        if (realG !== undefined && origGrams && origGrams > 0) {
          const ratio = realG / origGrams;
          acc.cal += i.cal * ratio; acc.p += i.p * ratio;
          acc.g += i.g * ratio; acc.l += i.l * ratio;
        } else {
          acc.cal += i.cal; acc.p += i.p; acc.g += i.g; acc.l += i.l;
        }
      }
    });
    return acc;
  }, {
    cal: Number(modeCarryover?.cal) || 0,
    p: Number(modeCarryover?.p) || 0,
    g: Number(modeCarryover?.g) || 0,
    l: Number(modeCarryover?.l) || 0,
  });

  // remaining peut être NÉGATIF si dépassement → affichage "en trop" en rouge
  const remaining = {
    cal: target.cal - consumed.cal,
    p: target.p - consumed.p,
    g: target.g - consumed.g,
    l: target.l - consumed.l,
  };

  // Handlers
  const toggleItem = (mealId, itemId) => {
    const key = `${mealId}-${itemId}`;
    updateUserData(currentUserId, (prev) => {
      const nextStatus = { ...prev.status };
      if (nextStatus[key] === 'done') nextStatus[key] = 'skip';
      else if (nextStatus[key] === 'skip') delete nextStatus[key];
      else nextStatus[key] = 'done';
      return { status: nextStatus, changesSinceAnalysis: prev.changesSinceAnalysis + 1 };
    });
  };

  const setRealQtyHandler = (mealId, itemId, grams) => {
    updateUserData(currentUserId, (prev) => ({
      realQty: { ...prev.realQty, [`${mealId}-${itemId}`]: grams }
    }));
  };

  const validateMeal = (mealId) => {
    const meal = plan.find(m => m.id === mealId);
    if (!meal) return;
    updateUserData(currentUserId, (prev) => {
      const nextStatus = { ...prev.status };
      meal.items.forEach(i => { nextStatus[`${mealId}-${i.id}`] = 'done'; });
      return { status: nextStatus, changesSinceAnalysis: prev.changesSinceAnalysis + 1 };
    });
  };

  // Plan : marquer un repas « fait », « pas pris » ou revenir à « à faire ».
  // « Fait » ne touche pas aux aliments déjà marqués (ex. remplacés par une recette).
  const setMealState = (mealId, state) => {
    updateUserData(currentUserId, (prev) => {
      const meal = prev.plan.find(m => m.id === mealId);
      if (!meal) return prev;
      const nextStatus = { ...prev.status };
      meal.items.forEach(item => {
        const key = `${mealId}-${item.id}`;
        if (state === 'done' && !nextStatus[key]) nextStatus[key] = 'done';
        if (state === 'skip' && nextStatus[key] !== 'done') nextStatus[key] = 'skip';
        if (state === 'reset') delete nextStatus[key];
      });
      return { status: nextStatus, changesSinceAnalysis: prev.changesSinceAnalysis + 1 };
    });
  };

  async function resetAllUsers(silent = false) {
    if (!silent && !confirm(`Réinitialiser la journée de ${BASE_PROFILE[accountProfileId].name} dans tous ses modes ?`)) return;
    const fresh = {};
    const freshHash = {};
    for (const uid of allowedUserIds) {
      fresh[uid] = { plan: deepClone(USERS[uid].plan), status: {}, insight: null, collapsed: {}, changesSinceAnalysis: 0, realQty: {} };
      freshHash[uid] = null;
    }
    setUsersData(fresh);
    lastAnalyzedHashRef.current = freshHash;
    setInsightError(null);
    if (previewMode) return;
    try {
      await storage.set('current-date', today());
      for (const uid of allowedUserIds) {
        await storage.set(`plan-${uid}`, JSON.stringify(USERS[uid].plan));
        await storage.set(`status-${uid}`, JSON.stringify({}));
        await storage.set(`insight-${uid}`, JSON.stringify(null));
      }
    } catch {}
  }

  const resetCurrentUser = async () => {
    if (!confirm(`Réinitialiser la journée de ${user.name} en mode ${user.modeLabel} ?`)) return;
    updateUserData(currentUserId, {
      plan: deepClone(USERS[currentUserId].plan),
      status: {}, insight: null, collapsed: {}, changesSinceAnalysis: 0, realQty: {}
    });
    lastAnalyzedHashRef.current[currentUserId] = null;
    setInsightError(null);
    if (previewMode) return;
    try {
      await storage.set(`plan-${currentUserId}`, JSON.stringify(USERS[currentUserId].plan));
      await storage.set(`status-${currentUserId}`, JSON.stringify({}));
      await storage.set(`insight-${currentUserId}`, JSON.stringify(null));
    } catch {}
  };

  // Repas terminé : replié automatiquement, sauf si le client l'a rouvert.
  const setCollapsedState = (mealId, value) => {
    updateUserData(currentUserId, (prev) => ({ collapsed: { ...prev.collapsed, [mealId]: value } }));
  };

  const toggleCollapse = (mealId) => {
    updateUserData(currentUserId, (prev) => ({
      collapsed: { ...prev.collapsed, [mealId]: !prev.collapsed[mealId] }
    }));
  };

  const swapProtein = (mealId, itemId, optionId) => {
    updateUserData(currentUserId, (prev) => {
      const newPlan = deepClone(prev.plan);
      const meal = newPlan.find(m => m.id === mealId);
      if (!meal) return prev;
      const item = meal.items.find(i => i.id === itemId);
      if (!item || !Array.isArray(item.options)) return prev;
      const option = item.options.find(o => o.id === optionId);
      if (!option) return prev;
      item.name = option.name;
      item.qty = option.qty;
      item.cal = option.cal;
      item.p = option.p;
      item.g = option.g;
      item.l = option.l;
      item.optionId = option.id;
      return { plan: newPlan, changesSinceAnalysis: prev.changesSinceAnalysis + 1 };
    });
  };

  // Swap any food item using ALIMENTS_DB (per-100g values × grams)
  const swapFood = (mealId, itemId, food, grams) => {
    const f = grams / 100;
    updateUserData(currentUserId, (prev) => {
      const newPlan = deepClone(prev.plan);
      const meal = newPlan.find(m => m.id === mealId);
      if (!meal) return prev;
      const item = meal.items.find(i => i.id === itemId);
      if (!item) return prev;
      item.name = food.name;
      item.qty = `${grams} g`;
      item.cal = Math.round(food.cal * f * 10) / 10;
      item.p   = Math.round(food.p   * f * 10) / 10;
      item.g   = Math.round(food.g   * f * 10) / 10;
      item.l   = Math.round(food.l   * f * 10) / 10;
      return { plan: newPlan, changesSinceAnalysis: prev.changesSinceAnalysis + 1 };
    });
  };

  // Ajouter manuellement un aliment hors plan à un meal
  const addManualFood = (mealId, food, grams) => {
    if (!food || !mealId) return;
    const g2 = parseFloat(grams) || 100;
    const f = g2 / 100;
    const safe = v => isNaN(parseFloat(v)) ? 0 : Math.round(parseFloat(v) * f * 10) / 10;
    const newItem = {
      id: `manual-${Date.now()}`,
      name: food.name || 'Aliment',
      qty: `${g2} g`,
      cal: safe(food.cal),
      p:   safe(food.p),
      g:   safe(food.g),
      l:   safe(food.l),
      aiAdded: true,
    };
    updateUserData(currentUserId, (prev) => {
      const newPlan = deepClone(prev.plan);
      const meal = newPlan.find(m => m.id === mealId);
      if (!meal) return prev;
      meal.items.push(newItem);
      const newStatus = { ...prev.status, [`${mealId}-${newItem.id}`]: 'done' };
      return { plan: newPlan, status: newStatus, changesSinceAnalysis: prev.changesSinceAnalysis + 1 };
    });
  };

  // Ajout exact d'une consommation connue (Starbucks, restaurant, étiquette, etc.).
  // Les valeurs saisies sont des totaux pour la portion, pas des valeurs pour 100 g.
  const addManualConsumption = (mealId, entry) => {
    if (!mealId || !entry?.name?.trim()) return;
    const number = value => {
      const parsed = Number.parseFloat(String(value).replace(',', '.'));
      return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 10) / 10 : 0;
    };
    const newItem = {
      id: `manual-${Date.now()}`,
      name: entry.name.trim(),
      qty: entry.qty.trim() || '1 portion',
      cal: number(entry.cal),
      p: number(entry.p),
      g: number(entry.g),
      l: number(entry.l),
      manualAdded: true,
      aiAdded: true,
    };
    updateUserData(currentUserId, prev => {
      const newPlan = deepClone(prev.plan);
      const meal = newPlan.find(m => m.id === mealId);
      if (!meal) return prev;
      meal.items.push(newItem);
      return {
        plan: newPlan,
        status: { ...prev.status, [`${mealId}-${newItem.id}`]: 'done' },
        changesSinceAnalysis: prev.changesSinceAnalysis + 1,
      };
    });
  };




  // Calculateur de recettes : préférences du client et ajout d'une recette au journal.
  const questionnaireForRecipes = nutritionProfile?.questionnaire_json;
  const recipePreferences = useMemo(() => buildPreferences(questionnaireForRecipes || {}), [questionnaireForRecipes]);
  const journalDayKey = localDateKey();
  const journalAvoidLists = useMemo(() => featuredAvoidLists(basePlan, { preferences: recipePreferences, dateKey: journalDayKey }), [currentUserId, recipePreferences, journalDayKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Historique des journées : score d'assiduité (14 jours) et parcours (180 jours).
  const [historyRows, setHistoryRows] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [historyVersion, setHistoryVersion] = useState(0);
  useEffect(() => {
    if (previewMode || !cloudReady || !session?.user?.id || !accountProfileId) return undefined;
    let cancelled = false;
    const [y, m, d] = journalDayKey.split('-').map(Number);
    const from = new Date(y, m - 1, d - (PROGRESSION_WINDOW_DAYS - 1));
    const fromDateKey = `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}-${String(from.getDate()).padStart(2, '0')}`;
    setHistoryLoading(true);
    loadDailyHistory({ userId: session.user.id, profileId: accountProfileId, fromDateKey, limit: 1000 })
      .then(rows => { if (!cancelled) { setHistoryRows(rows); setHistoryLoaded(true); } })
      .catch(error => reportAppError(error, { area: 'sync', operation: 'daily_history' }))
      .finally(() => { if (!cancelled) setHistoryLoading(false); });
    return () => { cancelled = true; };
  }, [previewMode, cloudReady, session?.user?.id, accountProfileId, journalDayKey, historyVersion]);

  // ── Jours passés : le client peut revenir jusqu'à 7 jours en arrière pour
  // cocher ou ajouter ce qu'il a mangé. On charge la ligne Supabase de ce jour
  // (mode actuel) ou, s'il n'y en a pas, le plan de référence vierge.
  const PAST_DAYS_LIMIT = 7;
  const pastDayKeys = useMemo(() => previousDateKeys(journalDayKey, PAST_DAYS_LIMIT), [journalDayKey]);
  const canEditPastDays = !previewMode && Boolean(session?.user?.id) && cloudReady;
  const openPastDay = async (dateKey) => {
    flushPastDaySave();
    if (!canEditPastDays || dateKey === journalDayKey || !pastDayKeys.includes(dateKey)) { setPastDay(null); return; }
    const uid = currentUserId;
    setPastDay({ dateKey, uid, data: null, loading: true, dirty: false, error: '' });
    try {
      const row = await loadDailyState({ userId: session.user.id, profileId: USERS[uid].profileId, modeId: USERS[uid].modeId, dateKey });
      const data = row ? {
        plan: Array.isArray(row.plan_json) && row.plan_json.length ? row.plan_json : deepClone(USERS[uid].plan),
        status: row.status_json || {},
        insight: row.insight_json || null,
        realQty: row.real_qty_json || {},
        collapsed: row.collapsed_json || {},
        changesSinceAnalysis: row.changes_since_analysis || 0,
      } : { plan: deepClone(USERS[uid].plan), status: {}, insight: null, collapsed: {}, changesSinceAnalysis: 0, realQty: {} };
      setPastDay(prev => (prev?.dateKey === dateKey && prev.uid === uid ? { ...prev, data, loading: false } : prev));
    } catch (error) {
      reportAppError(error, { area: 'sync', operation: 'past_day_load' });
      setPastDay(prev => (prev?.dateKey === dateKey ? { ...prev, loading: false, error: 'Impossible de charger cette journée. Vérifie ta connexion.' } : prev));
    }
  };
  // Sauvegarde de la journée passée (même table, autre date). La dernière
  // modification en attente est envoyée tout de suite si on quitte la journée.
  const pendingPastSaveRef = useRef(null);
  const flushPastDaySave = async () => {
    const pending = pendingPastSaveRef.current;
    if (!pending || !session?.user?.id) return;
    pendingPastSaveRef.current = null;
    const { dateKey, uid, data } = pending;
    setSyncState('saving');
    try {
      await saveDailyStates({ userId: session.user.id, dateKey, rows: [{ profileId: USERS[uid].profileId, modeId: USERS[uid].modeId, ...data }] });
      setSyncState('synced');
      setHistoryVersion(version => version + 1);
    } catch (error) {
      reportAppError(error, { area: 'sync', operation: 'past_day_save' });
      setSyncState('offline');
    }
  };
  const closePastDay = () => { flushPastDaySave(); setPastDay(null); };

  // Minuit, changement de mode ou d'onglet : on revient sur aujourd'hui
  // (les onglets Plan/Recettes travaillent toujours sur la journée en cours).
  useEffect(() => {
    if (pastDay && (pastDay.uid !== currentUserId || !pastDayKeys.includes(pastDay.dateKey) || activeSection !== 'journal')) closePastDay();
  }, [currentUserId, pastDayKeys, activeSection]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!pastDay?.dirty || !pastDay.data) return undefined;
    pendingPastSaveRef.current = { dateKey: pastDay.dateKey, uid: pastDay.uid, data: pastDay.data };
    setSyncState('saving');
    const timer = setTimeout(flushPastDaySave, 900);
    return () => clearTimeout(timer);
  }, [pastDay?.data, pastDay?.dirty]); // eslint-disable-line react-hooks/exhaustive-deps
  const adherenceHistory = useMemo(() => {
    // Aujourd'hui : les données en direct de l'app (plus fraîches que le cloud).
    const liveToday = Object.entries(usersData)
      .filter(([uid]) => USERS[uid]?.profileId === currentProfile)
      .map(([uid, data]) => ({ dateKey: journalDayKey, modeId: USERS[uid].modeId, plan: data.plan || [], status: data.status || {}, realQty: data.realQty || {} }));
    const rows = [...historyRows.filter(row => row.dateKey !== journalDayKey), ...liveToday];
    return buildAdherenceHistory(rows, {
      todayKey: journalDayKey,
      days: 14,
      targetForMode: modeId => {
        const base = USERS[`${currentProfile}-${modeId}`]?.plan;
        return base ? targetForPlan(base) : null;
      },
    });
  }, [historyRows, usersData, currentProfile, journalDayKey]);
  const progression = useMemo(() => {
    if (previewMode) return null;
    const liveToday = Object.entries(usersData)
      .filter(([uid]) => USERS[uid]?.profileId === currentProfile)
      .map(([uid, data]) => ({ dateKey: journalDayKey, modeId: USERS[uid].modeId, plan: data.plan || [], status: data.status || {}, realQty: data.realQty || {} }));
    const rows = [...historyRows.filter(row => row.dateKey !== journalDayKey), ...liveToday];
    return buildProgression(rows, {
      todayKey: journalDayKey,
      measurements: mesuresData[currentProfile] || [],
      weighInDays: dateKey => (calibrationForJourney ? isWeighInDay(calibrationForJourney, dateKey) : false),
      targetForMode: modeId => {
        const base = USERS[`${currentProfile}-${modeId}`]?.plan;
        return base ? targetForPlan(base) : null;
      },
    });
  }, [previewMode, historyRows, usersData, currentProfile, journalDayKey, mesuresData, nutritionProfile]); // eslint-disable-line react-hooks/exhaustive-deps
  // Les rappels push connaissent la série et les jours de pesée en cours (aucune donnée santé).
  const reminderWeighDays = prospectPhase ? (prospectPhase.id === 'stabilization' ? [1] : prospectPhase.weighInDays) : null;
  const reminderSnapshotKey = progression ? `${journalDayKey}:${progression.streak}:${(reminderWeighDays || []).join(',')}` : '';
  useEffect(() => {
    if (previewMode || !reminderSnapshotKey || !historyLoaded) return;
    syncReminderSnapshot({ streak: progression.streak, dateKey: journalDayKey, weighDays: reminderWeighDays }).catch(() => {});
  }, [reminderSnapshotKey, historyLoaded]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (activeSection !== 'semaine' || previewMode || tourOpen || batchTourOpen) return undefined;
    try { if (localStorage.getItem(BATCH_TOUR_KEY)) return undefined; } catch { return undefined; }
    const timer = setTimeout(() => setBatchTourOpen(true), 700);
    return () => clearTimeout(timer);
  }, [activeSection, previewMode, tourOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const closeTour = () => {
    setTourOpen(false);
    if (!previewMode) markTourSeen().catch(error => reportAppError(error, { area: 'onboarding', operation: 'tour_seen' }));
  };
  const toggleJourneyHidden = value => {
    setJourneyHidden(value);
    try { localStorage.setItem(HIDE_JOURNEY_KEY, value ? '1' : '0'); } catch { /* stockage indisponible */ }
  };
  // Recette choisie : elle remplace le repas prévu et compte dans le compteur du jour.
  const applyRecipeToMeal = (mealId, fitted) => {
    if (!mealId || !fitted?.recipe) return;
    updateUserData(currentUserId, prev => {
      const next = applyRecipe(prev, mealId, fitted);
      if (!next) return prev;
      // Le repas reste ouvert pour voir la recette, ses ingrédients et la portion.
      return { plan: next.plan, status: next.status, realQty: next.realQty, collapsed: { ...(prev.collapsed || {}), [mealId]: false }, changesSinceAnalysis: (prev.changesSinceAnalysis || 0) + 1 };
    });
  };
  // « Reste du jour » : la recette va dans le dernier repas et remplace tout
  // ce qui n'a pas été coché dans la journée (pas de double comptage).
  const applyRemainingRecipe = (fitted) => {
    const lastMeal = [...(plan || [])].reverse().find(m => !m.conditional);
    if (!lastMeal || !fitted?.recipe) return;
    updateUserData(currentUserId, prev => {
      const next = applyRecipe(prev, lastMeal.id, fitted, { coverRestOfDay: true });
      if (!next) return prev;
      return { plan: next.plan, status: next.status, realQty: next.realQty, collapsed: { ...(prev.collapsed || {}), [lastMeal.id]: false }, changesSinceAnalysis: (prev.changesSinceAnalysis || 0) + 1 };
    });
  };
  // « Revenir au plan » : la recette est retirée et les aliments prévus reviennent.
  const undoRecipeOnMeal = (mealId, itemId) => {
    updateUserData(currentUserId, prev => {
      const next = undoRecipe(prev, mealId, itemId);
      if (!next) return prev;
      return { plan: next.plan, status: next.status, realQty: next.realQty, changesSinceAnalysis: (prev.changesSinceAnalysis || 0) + 1 };
    });
  };

  // Admin: ouvre via URL #admin — compatible iOS Safari
  useEffect(() => {
    const checkHash = () => {
      if (window.location.hash === '#admin' || window.location.hash === '#Admin') {
        setShowAdmin(true);
        window.history.replaceState(null, '', window.location.pathname);
      }
    };
    // Check immédiat au chargement
    checkHash();
    // iOS Safari: vérifier aussi après 500ms (délai de rendu)
    const t = setTimeout(checkHash, 500);
    window.addEventListener('hashchange', checkHash);
    // Aussi sur focus (quand on revient sur l'onglet)
    window.addEventListener('focus', checkHash);
    return () => {
      clearTimeout(t);
      window.removeEventListener('hashchange', checkHash);
      window.removeEventListener('focus', checkHash);
    };
  }, []);


  // Scanner: reçoit le stream depuis le bouton MealCard
  const handleScannerReady = (mealId, mealName, stream) => {
    setScannerTarget({ mealId, mealName, stream });
  };

  // Admin: apply modified plan to usersData
  const handleAdminSavePlan = (profileId, modeId, newPlan) => {
    const uid = `${profileId}-${modeId}`;
    // Update in-memory state - spread to force re-render
    setUsersData(prev => ({ ...prev, [uid]: { ...prev[uid], plan: deepClone(newPlan) } }));
    // Persist to the same key the app reads on load
    try { storage.set(`plan-${uid}`, JSON.stringify(newPlan)).catch(()=>{}); } catch {}
  };

  // ===== SUIVI & MESURES HANDLERS =====

  // Auto-sync journal kcal → suivi du jour
  useEffect(() => {
    if (!currentProfile) return;
    const today = localDateKey();
    const calConsumed = Math.round(consumed.cal);
    if (calConsumed <= 0) return;
    setSuiviData(prev => {
      const existing = (prev[currentProfile] || {})[today] || {};
      const updated = {
        ...prev,
        [currentProfile]: {
          ...(prev[currentProfile] || {}),
          [today]: { ...existing, calJournal: calConsumed }
        }
      };
      try { localStorage.setItem(`coach-suivi-${currentProfile}`, JSON.stringify(updated[currentProfile])); } catch {}
      return updated;
    });
  }, [consumed.cal, currentProfile]);

  const updateSuivi = (profileId, dateKey, entry) => {
    setSuiviData(prev => {
      const updated = { ...prev, [profileId]: { ...(prev[profileId]||{}), [dateKey]: entry } };
      try { localStorage.setItem(`coach-suivi-${profileId}`, JSON.stringify(updated[profileId])); } catch {}
      return updated;
    });
  };

  const updateMesures = (profileId, action, data) => {
    setMesuresData(prev => {
      const current = [...(prev[profileId]||[])];
      let updated;
      if (action === 'add') updated = [...current, data];
      else if (action === 'edit') updated = current.map(e => e.id === data.id ? data : e);
      else if (action === 'delete') updated = current.filter(e => e.id !== data);
      else updated = current;
      const result = { ...prev, [profileId]: updated };
      try { localStorage.setItem(`coach-mesures-${profileId}`, JSON.stringify(updated)); } catch {}
      return result;
    });
  };

  // Load suivi + mesures from localStorage on mount
  useEffect(() => {
    const profiles = [accountProfileId];
    const sd = {};
    const md = {};
    profiles.forEach(pid => {
      try { const s = localStorage.getItem(`coach-suivi-${pid}`); if(s) sd[pid] = JSON.parse(s); } catch {}
      try { const m = localStorage.getItem(`coach-mesures-${pid}`); if(m) md[pid] = JSON.parse(m); } catch {}
    });
    if (Object.keys(sd).length) setSuiviData(sd);
    if (Object.keys(md).length) setMesuresData(md);
  }, [accountProfileId]);

  const applyAction = (actionIdx) => {
    if (!insight?.actions?.[actionIdx]) return;
    const action = insight.actions[actionIdx];

    updateUserData(currentUserId, (prev) => {
      const newPlan = deepClone(prev.plan);
      const meal = newPlan.find(m => m.id === action.meal_id);
      if (meal || action.type === 'mark_consumed' || action.type === 'mark_skipped') {
        switch (action.type) {
          case 'add_item':
            if (meal && action.item) meal.items.push({
              id: `ai-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              name: action.item.name, qty: action.item.qty || '',
              cal: Number(action.item.cal) || 0, p: Number(action.item.p) || 0,
              g: Number(action.item.g) || 0, l: Number(action.item.l) || 0,
              aiAdded: true,
            });
            break;
          case 'modify_item': {
            const item = meal?.items.find(i => i.id === action.item_id);
            if (item) {
              if (action.new_qty != null) item.qty = action.new_qty;
              if (action.new_cal != null) item.cal = Number(action.new_cal);
              if (action.new_p != null) item.p = Number(action.new_p);
              if (action.new_g != null) item.g = Number(action.new_g);
              if (action.new_l != null) item.l = Number(action.new_l);
              item.aiModified = true;
            }
            break;
          }
          case 'replace_item': {
            const item = meal?.items.find(i => i.id === action.item_id);
            if (item && action.item) {
              Object.assign(item, {
                name: action.item.name,
                qty: action.item.qty || '',
                cal: Number(action.item.cal) || 0,
                p: Number(action.item.p) || 0,
                g: Number(action.item.g) || 0,
                l: Number(action.item.l) || 0,
                aiModified: true,
              });
            }
            break;
          }
          case 'replace_meal':
            if (meal && Array.isArray(action.replacement_items)) {
              meal.items = [
                ...meal.items.filter(item => item.suppl || prev.status[`${meal.id}-${item.id}`]),
                ...action.replacement_items.map((item, replacementIdx) => ({
                  ...item,
                  id: `ai-meal-${Date.now()}-${replacementIdx}-${Math.random().toString(36).slice(2, 7)}`,
                  aiReplacement: true,
                })),
              ];
            }
            break;
          case 'remove_item':
            if (meal) meal.items = meal.items.filter(i => i.id !== action.item_id);
            break;
          default: break;
        }
      }

      const nextStatus = { ...prev.status };
      if (action.type === 'mark_consumed') nextStatus[`${action.meal_id}-${action.item_id}`] = 'done';
      else if (action.type === 'mark_skipped') nextStatus[`${action.meal_id}-${action.item_id}`] = 'skip';

      const nextInsight = prev.insight ? {
        ...prev.insight,
        actions: prev.insight.actions.map((a, i) => {
          if (i === actionIdx) return { ...a, applied: 'accepted' };
          if (action.option_group && a.option_group === action.option_group && a.applied === 'pending') {
            return { ...a, applied: 'replaced' };
          }
          return a;
        })
      } : prev.insight;

      return {
        plan: newPlan, status: nextStatus, insight: nextInsight,
        changesSinceAnalysis: prev.changesSinceAnalysis + 1
      };
    });
  };

  const refuseAction = (actionIdx) => {
    updateUserData(currentUserId, (prev) => ({
      insight: prev.insight ? {
        ...prev.insight,
        actions: prev.insight.actions.map((a, i) => i === actionIdx ? { ...a, applied: 'refused' } : a)
      } : prev.insight
    }));
  };

  const requestAlternative = (actionIdx) => {
    const userData = usersData[currentUserId];
    const action = userData?.insight?.actions?.[actionIdx];
    if (!action) return;

    // Construit une description de l'action refusée pour donner le contexte à l'IA
    const currentPlan = userData.plan;
    const meal = currentPlan.find(m => m.id === action.meal_id);
    const mealName = meal?.name || action.meal_id;
    let actionDesc = '';

    if (action.type === 'add_item' && action.item) {
      actionDesc = `ajouter "${action.item.name}"${action.item.qty ? ` (${action.item.qty})` : ''} à ${mealName}`;
    } else if (action.type === 'modify_item') {
      const it = meal?.items.find(i => i.id === action.item_id);
      actionDesc = `modifier "${it?.name || 'cet item'}" dans ${mealName}`;
    } else if (action.type === 'remove_item') {
      const it = meal?.items.find(i => i.id === action.item_id);
      actionDesc = `retirer "${it?.name || 'cet item'}" de ${mealName}`;
    } else if (action.type === 'replace_item') {
      const it = meal?.items.find(i => i.id === action.item_id);
      actionDesc = `remplacer "${it?.name || 'cet aliment'}" par "${action.item?.name || 'la proposition'}" dans ${mealName}`;
    } else if (action.type === 'replace_meal') {
      actionDesc = `remplacer le repas ${mealName} par ${action.replacement_items?.map(item => item.name).join(', ') || 'la proposition'}`;
    } else if (action.type === 'mark_consumed' || action.type === 'mark_skipped') {
      const it = meal?.items.find(i => i.id === action.item_id);
      actionDesc = `${action.type === 'mark_consumed' ? 'marquer comme consommé' : 'marquer comme sauté'} "${it?.name || 'cet item'}"`;
    }

    // Marque l'action comme "remplacement demandé" pour qu'elle s'affiche en gris
    updateUserData(currentUserId, (prev) => ({
      insight: prev.insight ? {
        ...prev.insight,
        actions: prev.insight.actions.map((a, i) => i === actionIdx ? { ...a, applied: 'replaced' } : a)
      } : prev.insight
    }));

    // Construit la question contextuelle pour l'IA
    const impactStr = action.impact
      ? ` (effet visé: ${action.impact.cal >= 0 ? '+' : ''}${action.impact.cal?.toFixed(0) || 0} kcal, ${action.impact.p >= 0 ? '+' : ''}${action.impact.p?.toFixed(1) || 0}g P, ${action.impact.g >= 0 ? '+' : ''}${action.impact.g?.toFixed(1) || 0}g G, ${action.impact.l >= 0 ? '+' : ''}${action.impact.l?.toFixed(1) || 0}g L)`
      : '';
    const question = `Je refuse ta proposition de ${actionDesc}${impactStr}. Propose-moi une ALTERNATIVE DIFFÉRENTE qui apporte un effet similaire sur les macros — pas le même aliment, autre chose.`;

    generateInsight(question);
  };

  async function generateInsight(userQuestion = null, options = {}) {
    if (!options.skipHealthConsent && relevantHealthContext && aiHealthDecision === 'unasked') {
      setPendingAiHealthRequest({ userQuestion });
      return;
    }
    if (Date.now() < rateLimitedUntil) {
      const wait = Math.ceil((rateLimitedUntil - Date.now()) / 1000);
      setInsightError(`Limite API atteinte. Attends ${wait}s.`);
      return;
    }

    const hash = stateHash(plan, status);
    if (!userQuestion && hash === lastAnalyzedHashRef.current[currentUserId] && insight) return;

    setInsightLoading(true);
    setInsightError(null);
    lastAiRequestRef.current = { userQuestion, options };

    try {
      const isModeTransitionOptimization = userQuestion?.startsWith('Changement de mode :');
      const includeHealthContext = options.includeHealthContext === true || aiHealthDecision === 'granted';
      const aiHealthContext = buildAiHealthContext(questionnaire, includeHealthContext);
      const taskType = taskTypeForQuestion(userQuestion);
      // Solde insuffisant connu d'avance : on ouvre directement « Ajouter des crédits ».
      if (needsCreditsBeforeCall(aiCredits.status, taskType)) {
        setCreditsModal('no_credits');
        return;
      }
      // Données structurées uniquement : les instructions sont construites par le
      // serveur (lors d'un changement de mode, seuls les aliments encore à venir partent).
      const context = buildAiContext({
        profile: user.profile,
        time: currentTime.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
        plan, status, target, consumed, remaining,
        healthContext: aiHealthContext || '',
        modeTransition: isModeTransitionOptimization,
      });

      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (!accessToken) throw new Error('Session expirée. Reconnecte-toi.');

      const apiEndpoint = import.meta.env.VITE_API_ENDPOINT;
      if (!apiEndpoint) throw new Error('Le proxy OpenAI n’est pas configuré.');

      const response = await fetch(apiEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          taskType,
          context,
          userQuestion: userQuestion || null,
        })
      });

      if (!response.ok && response.status !== 401) {
        const errBody = await response.clone().json().catch(() => null);
        aiCredits.applyBilling(errBody?.billing);
        const creditMessage = creditErrorMessage(errBody?.code, { required: errBody?.required, refunded: errBody?.billing?.refunded });
        if (creditMessage) {
          if (errBody.code === 'no_credits') {
            aiCredits.refresh();
            setCreditsModal('no_credits');
            lastAiRequestRef.current = null;
          }
          setInsightError(creditMessage);
          return;
        }
      }
      if (response.status === 429) {
        setRateLimitedUntil(Date.now() + 60000);
        setInsightError(`⏳ Limite OpenAI atteinte. Réessaie dans 1 minute.`);
        return;
      }
      if (!response.ok) {
        let errBody = null;
        try { errBody = await response.json(); } catch {}
        const apiError = new Error(`AI API ${response.status}`);
        apiError.status = response.status;
        apiError.code = errBody?.code || 'ai_api_error';
        apiError.retryable = errBody?.retryable === true || response.status >= 500;
        throw apiError;
      }

      const data = await response.json();
      aiCredits.applyBilling(data.billing);
      // Conserve uniquement des compteurs agrégés sur l'appareil (aucun contenu de repas).
      // Cela permet d'estimer les coûts futurs depuis les valeurs réelles renvoyées par l'API.
      if (data.usage) {
        try {
          const usageKey = 'coach-nutrition-api-usage-v1';
          const previous = JSON.parse(localStorage.getItem(usageKey) || '{}');
          const today = localDateKey();
          const day = previous[today] || { calls: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
          previous[today] = {
            calls: day.calls + 1,
            input: day.input + (data.usage.input_tokens || 0),
            output: day.output + (data.usage.output_tokens || 0),
            cacheRead: day.cacheRead + (data.usage.cached_input_tokens || 0),
            cacheWrite: day.cacheWrite,
            model: data.model || 'gpt-5-mini'
          };
          localStorage.setItem(usageKey, JSON.stringify(previous));
        } catch {
          // Le suivi de coût ne doit jamais bloquer l'analyse nutritionnelle.
        }
      }
      const parsed = data.analysis ? validateAiAnalysis(data.analysis, plan, status) : null;

      if (!parsed) {
        const validationError = new Error('AI analysis validation failed');
        validationError.code = 'invalid_ai_analysis';
        validationError.retryable = true;
        throw validationError;
      }
      if (parsed.clarifying_question) {
        parsed.headline = 'J’ai besoin d’une précision';
        parsed.summary = parsed.clarifying_question;
        parsed.actions = [];
      }

      // 🔥 AUTO-APPLY: applique immédiatement les actions marquées auto_apply: true
      // et tracke leur impact total pour affichage visuel
      const rawActions = Array.isArray(parsed.actions) ? parsed.actions : [];

      // 🛡️ ANTI-DOUBLE-COMPTAGE: si l'IA fait plusieurs actions auto_apply sur le MÊME aliment
      // (ex: add_item "chocolat" + mark_consumed sur choco-e1 du plan), on ne garde QUE la première.
      const normalize = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
      const seenFoodKeys = new Set();
      const dedupedActions = rawActions.map(action => {
        if (!action.auto_apply) return action;
        // Résoud le nom de l'aliment selon le type d'action
        let foodName = '';
        if (action.type === 'add_item') foodName = action.item?.name || '';
        else if (action.type === 'modify_item' || action.type === 'remove_item' || action.type === 'mark_consumed' || action.type === 'mark_skipped') {
          // Cherche l'item dans le plan actuel
          const m = plan.find(mm => mm.id === action.meal_id);
          const it = m?.items.find(i => i.id === action.item_id);
          foodName = it?.name || '';
        }
        const key = normalize(foodName);
        if (key && seenFoodKeys.has(key)) {
          // Doublon détecté → on dégrade en pending pour ne pas double-compter
          return { ...action, auto_apply: false, _deduplicated: true };
        }
        if (key) seenFoodKeys.add(key);
        return action;
      });

      const autoImpact = { cal: 0, p: 0, g: 0, l: 0 };
      let autoCount = 0;

      setUsersData(prev => {
        const u = prev[currentUserId];
        // Deep clone du plan pour pouvoir muter sans risque
        const newPlan = u.plan.map(m => ({ ...m, items: m.items.map(i => ({ ...i })) }));
        const newStatus = { ...u.status };

        const processedActions = dedupedActions.map(action => {
          if (!action.auto_apply) {
            return { ...action, applied: action._deduplicated ? 'duplicate' : 'pending' };
          }

          const meal = newPlan.find(m => m.id === action.meal_id);
          let didApply = false;

          if (action.type === 'add_item' && meal && action.item?.name) {
            const newItem = {
              id: `ai-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              name: action.item.name,
              qty: action.item.qty || '',
              cal: Number(action.item.cal) || 0,
              p: Number(action.item.p) || 0,
              g: Number(action.item.g) || 0,
              l: Number(action.item.l) || 0,
              aiAdded: true,
            };
            meal.items.push(newItem);
            // Déclaration de consommation → on marque aussi consommé
            newStatus[`${action.meal_id}-${newItem.id}`] = 'done';
            autoImpact.cal += newItem.cal;
            autoImpact.p += newItem.p;
            autoImpact.g += newItem.g;
            autoImpact.l += newItem.l;
            didApply = true;
          } else if (action.type === 'modify_item' && meal && action.item_id) {
            const item = meal.items.find(i => i.id === action.item_id);
            if (item) {
              const oc = item.cal, op = item.p, og = item.g, ol = item.l;
              if (action.new_qty != null) item.qty = action.new_qty;
              if (action.new_cal != null) item.cal = Number(action.new_cal);
              if (action.new_p != null) item.p = Number(action.new_p);
              if (action.new_g != null) item.g = Number(action.new_g);
              if (action.new_l != null) item.l = Number(action.new_l);
              item.aiModified = true;
              // Impact = delta uniquement si l'item est déjà coché consommé
              if (newStatus[`${action.meal_id}-${action.item_id}`] === 'done') {
                autoImpact.cal += (item.cal - oc);
                autoImpact.p += (item.p - op);
                autoImpact.g += (item.g - og);
                autoImpact.l += (item.l - ol);
              }
              didApply = true;
            }
          } else if (action.type === 'remove_item' && meal && action.item_id) {
            const idx = meal.items.findIndex(i => i.id === action.item_id);
            if (idx >= 0) {
              const removed = meal.items[idx];
              const wasDone = newStatus[`${action.meal_id}-${action.item_id}`] === 'done';
              if (wasDone) {
                autoImpact.cal -= removed.cal;
                autoImpact.p -= removed.p;
                autoImpact.g -= removed.g;
                autoImpact.l -= removed.l;
              }
              meal.items.splice(idx, 1);
              delete newStatus[`${action.meal_id}-${action.item_id}`];
              didApply = true;
            }
          } else if (action.type === 'mark_consumed' && action.item_id) {
            const wasDone = newStatus[`${action.meal_id}-${action.item_id}`] === 'done';
            newStatus[`${action.meal_id}-${action.item_id}`] = 'done';
            if (!wasDone) {
              const item = meal?.items.find(i => i.id === action.item_id);
              if (item) {
                autoImpact.cal += item.cal;
                autoImpact.p += item.p;
                autoImpact.g += item.g;
                autoImpact.l += item.l;
              }
            }
            didApply = true;
          } else if (action.type === 'mark_skipped' && action.item_id) {
            const wasDone = newStatus[`${action.meal_id}-${action.item_id}`] === 'done';
            newStatus[`${action.meal_id}-${action.item_id}`] = 'skip';
            if (wasDone) {
              const item = meal?.items.find(i => i.id === action.item_id);
              if (item) {
                autoImpact.cal -= item.cal;
                autoImpact.p -= item.p;
                autoImpact.g -= item.g;
                autoImpact.l -= item.l;
              }
            }
            didApply = true;
          }

          if (didApply) autoCount++;
          return { ...action, applied: didApply ? 'accepted' : 'pending' };
        });

        const newInsight = {
          headline: parsed.headline || 'Analyse',
          summary: parsed.summary || '',
          observations: Array.isArray(parsed.observations) ? parsed.observations : [],
          actions: processedActions,
          timestamp: Date.now(),
          question: userQuestion || null,
          autoApplied: autoCount > 0 ? { count: autoCount, impact: autoImpact } : null,
        };

        return {
          ...prev,
          [currentUserId]: {
            ...u,
            plan: newPlan,
            status: newStatus,
            insight: newInsight,
            collapsed: { ...u.collapsed, ...Object.fromEntries(processedActions.filter(a => a.type === 'add_item' && a.applied === 'accepted').map(a => [a.meal_id, false])) },
            changesSinceAnalysis: 0,
          },
        };
      });

      lastAnalyzedHashRef.current[currentUserId] = hash;
      lastAiRequestRef.current = null;
      if (userQuestion) {
        // Si c'est une demande d'alternative → ouvrir directement Adaptations (où sera la nouvelle proposition)
        // Sinon → Bilan (analyse globale)
        setTab(userQuestion.startsWith('Je refuse ta proposition de') ? 'plan' : 'bilan');
      }
    } catch (e) {
      reportAppError(e, { area: 'ai', operation: 'generate_insight' });
      setInsightError(friendlyAiError(e));
    } finally {
      setInsightLoading(false);
    }
  }

  const sendChat = () => {
    if (!chatInput.trim() || insightLoading) return;
    const q = chatInput.trim();
    setChatInput('');
    generateInsight(q);
  };

  const answerAiHealthConsent = async (granted) => {
    const request = pendingAiHealthRequest;
    setPendingAiHealthRequest(null);
    setAiHealthDecision(granted ? 'granted' : 'declined');
    if (nutritionProfile) {
      const updatedQuestionnaire = {
        ...questionnaire,
        aiHealthContextConsent: granted,
        aiHealthContextConsentAt: new Date().toISOString(),
      };
      saveNutritionProfile({ ...nutritionProfile, questionnaire_json: updatedQuestionnaire })
        .catch(error => reportAppError(error, { area: 'ai_consent', operation: 'save' }));
    }
    if (request) {
      generateInsight(request.userQuestion, { skipHealthConsent: true, includeHealthContext: granted });
    }
  };

  // Switch de PROFIL : on revient sur le dernier mode utilisé pour ce profil
  const handleProfileSwitch = (profileId) => {
    if (profileId === currentProfile) return;
    const mode = lastModeByProfile[profileId] || DEFAULT_MODE_BY_PROFILE[profileId];
    setCurrentUserId(`${profileId}-${mode}`);
    setInsightError(null);
    setTab('bilan');
  };

  // Switch de MODE : le plan alimentaire change, mais le bilan réellement consommé
  // reste acquis. Le nouveau plan repart proprement pour éviter tout double comptage.
  const applyModeSwitch = (modeId) => {
    if (modeId === currentMode) return;
    const nextUserId = `${currentProfile}-${modeId}`;
    const hasConsumed = consumed.cal > 0 || consumed.p > 0 || consumed.g > 0 || consumed.l > 0;
    if (hasConsumed) {
      const transferred = transferModeConsumption({
        sourcePlan: plan,
        sourceStatus: status,
        sourceRealQty: realQty,
        destinationPlan: USERS[nextUserId].plan,
        consumed,
        currentMode,
      });
      transferred.realQty.__modeCarryover.fromModeLabel = user.modeLabel;

      updateUserData(nextUserId, {
        plan: transferred.plan,
        status: transferred.status,
        insight: null,
        collapsed: {},
        changesSinceAnalysis: 1,
        realQty: transferred.realQty,
      });
      lastAnalyzedHashRef.current[nextUserId] = null;
    }
    setCurrentUserId(nextUserId);
    setLastModeByProfile(prev => ({ ...prev, [currentProfile]: modeId }));
    setInsightError(null);
    setTab('bilan');
  };

  const handleModeSwitch = (modeId) => {
    if (modeId === currentMode) return;
    const hasConsumed = consumed.cal > 0 || consumed.p > 0 || consumed.g > 0 || consumed.l > 0;
    if (hasConsumed) {
      setPendingModeId(modeId);
      return;
    }
    applyModeSwitch(modeId);
  };

  const optimizeRemainingAfterModeSwitch = () => {
    generateInsight(
      `Changement de mode : optimise uniquement les quantités et aliments des repas restants du mode ${user.modeLabel} pour approcher les macros RESTANT. Ce qui est déjà consommé est définitif et ne doit jamais être ajouté une seconde fois.`
    );
  };

  // UI data
  const dateLabel = currentTime.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  const timeLabel = currentTime.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const hours = currentTime.getHours();
  const subtitle = hours < 11 ? `Matinée jusqu'à ${timeLabel} · Plan journalier complet`
    : hours < 14 ? `Suivi matinée jusqu'à ${timeLabel} · Plan journalier complet`
    : hours < 18 ? `Suivi de la journée jusqu'à ${timeLabel} · Plan journalier complet`
    : `Journée presque terminée · Plan journalier complet`;

  const pendingActions = insight?.actions?.filter(a => a.applied === 'pending').length || 0;
  const observationsCount = insight?.observations?.length || 0;
  const remainingItems = plan.map(m => ({
    ...m,
    pendingItems: m.items.filter(i => !status[`${m.id}-${i.id}`] && !i.suppl)
  })).filter(m => m.pendingItems.length > 0);

  const RING_COLORS = { cal: '#3b82f6', p: '#10b981', g: '#f59e0b', l: '#ec4899' };
  const isRateLimited = Date.now() < rateLimitedUntil;
  const rateLimitWait = isRateLimited ? Math.ceil((rateLimitedUntil - Date.now()) / 1000) : 0;
  const canAnalyze = !previewMode && !insightLoading && !isRateLimited;
  const stateChanged = changesSinceAnalysis > 0;

  // Une seule carte au-dessus des repas, par ordre d'importance (la pesée garde sa propre carte).
  const topCard = pastDay || (weighInAction && !pastDay) ? null
    : remindersPrompt && !tourOpen && hasSeenTour(session) && session?.user?.id ? 'reminders'
      : cycleQuestionnaire && currentProfile === accountProfileId ? 'cycle'
        : progression && !journeyHidden ? 'journey'
          : progression && journeyHidden ? 'journey-line' : null;

  return (
    <div className="cockpit-page min-h-screen bg-stone-50 p-3 sm:p-6">
      <div className="max-w-3xl mx-auto pb-24 safe-bottom">
        {previewMode && (
          <div className="mb-3 flex items-center justify-between gap-3 rounded-2xl border border-violet-200 bg-violet-50 p-3 shadow-sm">
            <div><p className="text-xs font-black uppercase tracking-widest text-violet-700">Aperçu coach</p><p className="mt-0.5 text-xs text-violet-900">Prospect fictif · aucune donnée enregistrée</p></div>
            <button type="button" onClick={onExitPreview} className="min-h-11 shrink-0 rounded-xl bg-violet-600 px-3 text-xs font-black text-white">Retour à Luca</button>
          </div>
        )}
        {!previewMode && !accessContext?.is_coach && <ClientCoachAccess section={activeSection} />}
        {/* Journal section - hidden when other section active */}
      <div style={{display: activeSection !== 'journal' ? 'none' : 'block'}}>
        {/* Header */}
        <div className="flex items-center justify-between mb-3 px-1">
          <div>
            <p className="flex flex-wrap items-center gap-x-2 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#5cffc8]">
              <span className="ck-live" aria-hidden="true" />
              <span>{currentTime.toLocaleDateString('fr-FR', { weekday: 'short' })} {dateLabel} · {timeLabel}</span>
              <span className={`inline-flex items-center gap-1 normal-case tracking-normal font-semibold ${syncState === 'synced' ? 'text-emerald-700' : syncState === 'offline' ? 'text-amber-700' : 'text-stone-400'}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${syncState === 'synced' ? 'bg-emerald-500' : syncState === 'offline' ? 'bg-amber-500' : 'bg-stone-300'}`} />
                {syncState === 'synced' ? 'Sauvegardé' : syncState === 'offline' ? 'Hors ligne' : syncState === 'saving' ? 'Sauvegarde…' : syncState === 'preview' ? 'Aperçu local' : 'Synchronisation…'}
              </span>
            </p>
            <h1 className="mt-1 font-display text-[26px] font-semibold leading-tight text-stone-900">Bonjour <span className="ck-gradient-text">{BASE_PROFILE[accountProfileId]?.name || ''}</span></h1>
            {pastDay && <p className="text-[13px] text-stone-500">Journal du {longDayLabel(pastDay.dateKey)}</p>}
          </div>
          <div className="flex items-center gap-1">
            <button type="button" data-tour="help" onClick={() => setTourOpen(true)} aria-label="Comment utiliser l’application" title="Comment ça marche ?" className="flex h-11 w-11 items-center justify-center rounded-xl text-stone-500 active:bg-stone-100">
              <HelpCircle size={18} />
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              aria-label={previewMode ? "Quitter l’aperçu" : "Se déconnecter"}
              className="flex h-11 w-11 items-center justify-center rounded-xl text-stone-500 active:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-70"
              title={previewMode ? "Quitter l’aperçu" : "Se déconnecter"}
            >
              {signingOut ? <Loader2 size={17} className="animate-spin" /> : <LogOut size={17} />}
            </button>
            {!pastDay && <button onClick={resetCurrentUser} aria-label="Réinitialiser la journée" className="flex h-11 w-11 items-center justify-center rounded-xl text-stone-400 active:bg-stone-100" title={`Réinitialiser ${user.name} · ${user.modeLabel}`}>
              <RotateCcw size={16} />
            </button>}
          </div>
        </div>

        {/* Profile + Mode Switchers */}
        <div data-tour="modes"><ModeSwitcher currentProfile={currentProfile} currentMode={currentMode} onSelect={handleModeSwitch} /></div>
        {/* Une seule carte à la fois au-dessus des repas : la plus utile du jour. */}
        {topCard === 'cycle' && activeSection === 'journal' && !pastDay && cycleQuestionnaire && currentProfile === accountProfileId && (
          <CycleCard userId={session?.user?.id} questionnaire={cycleQuestionnaire} hasCycleMode={Boolean(nutritionProfile?.plan_modes_json?.cycle)} currentMode={currentMode} onSwitchMode={handleModeSwitch} onSyncStart={async dateKey => { const saved = await saveCycleStartCloud(nutritionProfile, dateKey); onProfileUpdate?.(saved); }} />
        )}
        {topCard === 'journey' && progression && !journeyHidden && <JourneyCard progression={progression} lowIntake={lowIntakePattern(adherenceHistory?.series).flagged} onOpen={() => setJourneyOpen(true)} />}
        {topCard === 'reminders' && (
          <RemindersCard variant="prompt" userId={session.user.id} weighDays={reminderWeighDays || undefined} onDone={() => setRemindersPrompt(false)} />
        )}
        {progression && journeyHidden && lowIntakePattern(adherenceHistory?.series).flagged && <LowIntakeNote />}
        {topCard === 'journey-line' && (
          <button type="button" onClick={() => setJourneyOpen(true)} className="mb-3 flex min-h-11 w-full items-center justify-center rounded-xl border border-stone-200 bg-white text-xs font-semibold text-stone-500">🔥 Série {progression.streak} · Niveau {progression.level.level} — voir mon parcours</button>
        )}

        {pendingModeId && (
          <div className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/45 p-3 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="mode-switch-title">
            <div className="w-full max-w-md rounded-3xl border border-violet-100 bg-white p-5 shadow-2xl">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-violet-100 text-violet-700"><Repeat size={20} /></div>
                <div>
                  <h2 id="mode-switch-title" className="text-lg font-black text-slate-950">
                    Passer en mode {MODES_BY_PROFILE[currentProfile]?.find(mode => mode.id === pendingModeId)?.label || pendingModeId} ?
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">
                    <strong>{Math.round(consumed.cal)} kcal déjà consommées seront conservées.</strong> Les aliments identiques, les quantités réelles et les aliments sautés seront reportés ; le reste de la journée sera recalculé selon le nouveau mode.
                  </p>
                </div>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <button type="button" onClick={() => setPendingModeId(null)} className="min-h-12 rounded-2xl border border-slate-200 bg-white px-4 font-bold text-slate-600 active:bg-slate-100">Annuler</button>
                <button
                  type="button"
                  onClick={() => {
                    const modeId = pendingModeId;
                    setPendingModeId(null);
                    applyModeSwitch(modeId);
                  }}
                  className="min-h-12 rounded-2xl bg-violet-600 px-4 font-black text-white shadow-lg shadow-violet-200 active:bg-violet-700"
                >
                  Confirmer
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Choix du jour : aujourd'hui ou un des 7 jours précédents */}
        {canEditPastDays && (
          <div className="mt-3 -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Choisir la journée">
            {[journalDayKey, ...pastDayKeys].map(dateKey => {
              const selected = (pastDay?.dateKey || journalDayKey) === dateKey;
              return (
                <button
                  key={dateKey}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => (dateKey === journalDayKey ? closePastDay() : openPastDay(dateKey))}
                  className={`min-h-10 shrink-0 rounded-full border px-3.5 text-xs font-bold transition active:scale-[0.97] ${selected ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-200 bg-white text-stone-600'}`}
                >
                  {shortDayLabel(dateKey, journalDayKey)}
                </button>
              );
            })}
          </div>
        )}
        {pastDay && (
          <div className="mt-2 flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3">
            <CalendarDays size={18} className="shrink-0 text-amber-700" />
            <p className="min-w-0 flex-1 text-xs leading-relaxed text-amber-900">
              Tu complètes <strong>{longDayLabel(pastDay.dateKey)}</strong> · mode {user.modeLabel}. Coche ce que tu as mangé ce jour-là, c’est enregistré automatiquement.
            </p>
            <button type="button" onClick={closePastDay} className="min-h-10 shrink-0 rounded-xl bg-amber-900 px-3 text-xs font-bold text-white">Aujourd’hui</button>
          </div>
        )}

        {weighInAction && !pastDay && (
          <button
            type="button"
            onClick={() => {
              setMeasurementCaptureRequest({ id: Date.now(), dateKey: weighInAction.dateKey });
              setActiveSection('mesures');
            }}
            data-tour="weigh"
            className="mb-4 mt-3 w-full rounded-2xl border border-stone-200 bg-white p-4 text-left text-stone-900 shadow-sm transition active:scale-[0.99] active:bg-stone-50"
            aria-label={`Ajouter la pesée du ${weighInAction.dayLabel}`}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold">Pesée requise · Phase {weighInAction.phase.id === 'initial' ? '1' : weighInAction.phase.id === 'adjustment' ? '2' : '3'}</p>
                <p className="mt-1 text-xs leading-relaxed text-stone-600">Aujourd’hui {weighInAction.dayLabel}, ajoute ton poids du matin à jeun. La carte disparaîtra dès l’enregistrement.</p>
                <span className="mt-2 inline-flex min-h-10 items-center rounded-xl bg-stone-900 px-3 text-xs font-bold text-white">Ajouter mon poids</span>
              </div>
              <span className="shrink-0 rounded-full bg-stone-100 px-3 py-1.5 text-[11px] font-bold text-stone-700">Semaine {weighInAction.phase.week}</span>
            </div>
          </button>
        )}
        {healthAdvisory && (
          <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900"><strong>Information santé :</strong> {healthAdvisory}</div>
        )}

        {/* RÉSUMÉ DU JOUR (compact) puis REPAS : l'action principale dès le 1er écran */}
        {pastDay && !pastDayActive ? (
          <div className="my-6 flex items-center justify-center gap-2 rounded-2xl border border-stone-200 bg-white p-8 text-sm text-stone-500">
            {pastDay.loading ? <><Loader2 size={18} className="animate-spin" /> Chargement de la journée…</> : <span className="text-amber-700">{pastDay.error || 'Journée indisponible.'}</span>}
          </div>
        ) : (<Fragment key={pastDay?.dateKey || 'today'}>
        <div data-tour="summary"><DaySummaryBar consumed={consumed} target={target} remaining={remaining} /></div>
        <div className="mb-4">

              <div className="mb-2 mt-5 flex items-baseline justify-between px-1">
                <h2 className="text-base font-semibold text-stone-900">Ta journée</h2>
                <span className="font-mono text-[11px] tracking-[0.12em] text-stone-500">{plan.filter(m => !m.conditional).length} REPAS · {plan.filter(m => !m.conditional && m.items.length && m.items.every(i => status[`${m.id}-${i.id}`])).length} FAIT{plan.filter(m => !m.conditional && m.items.length && m.items.every(i => status[`${m.id}-${i.id}`])).length > 1 ? 'S' : ''}</span>
              </div>
              <div className="relative space-y-2 pl-7">
                <span className="pointer-events-none absolute bottom-6 left-[9px] top-6 w-0.5 rounded-full bg-gradient-to-b from-[#5cffc8] via-[rgba(56,217,255,0.35)] to-white/5" aria-hidden="true" />
                {plan.map((meal, mealIndex) => {
                  const mealDone = meal.items.length > 0 && meal.items.every(item => status[`${meal.id}-${item.id}`]);
                  const nextIndex = plan.findIndex(row => !row.conditional && !(row.items.length > 0 && row.items.every(item => status[`${row.id}-${item.id}`])));
                  const isNext = mealIndex === nextIndex;
                  return (
                  <div key={meal.id} className="relative" data-tour={mealIndex === plan.findIndex(row => !row.conditional) ? 'meal' : undefined}>
                  <span aria-hidden="true" className={`absolute -left-[26px] top-5 h-4 w-4 rounded-full border-2 ${mealDone ? 'border-[#5cffc8] bg-[#5cffc8] shadow-[0_0_14px_#5cffc8]' : isNext ? 'border-[#38d9ff] bg-[#04060a]' : 'border-white/20 bg-[#04060a]'}`} style={isNext ? { animation: 'ck-ping 2s ease-out infinite' } : undefined} />
                  <div className={isNext ? 'ck-glow rounded-2xl' : ''}>
                  <MealCard
                    meal={meal}
                    status={status}
                    realQty={realQty}
                    isCollapsed={collapsed[meal.id] ?? !isNext}
                    onToggleCollapse={mealId => setCollapsedState(mealId, !(collapsed[mealId] ?? !isNext))}
                    recipeStrip={!meal.conditional && !meal.items.some(item => status[`${meal.id}-${item.id}`] === 'done') && mealMacros(meal).cal >= 60
                      ? <MealRecipeStrip meal={meal} preferences={recipePreferences} dateKey={localDateKey()} avoid={journalAvoidLists[meal.id]} onUseRecipe={applyRecipeToMeal} />
                      : null}
                    onToggleItem={toggleItem}
                    onUndoRecipe={undoRecipeOnMeal}
                    onValidateMeal={validateMeal}
                    onSwapProtein={swapProtein}
                    onSwapFood={swapFood}
                    onAddManualFood={addManualFood}
                    onAddManualConsumption={addManualConsumption}
                    onScannerReady={handleScannerReady}
                    favorites={foodFavorites}
                    onSaveFavorite={handleSaveFavorite}
                    onDeleteFavorite={handleDeleteFavorite}
                    onSetRealQty={setRealQtyHandler}
                    accent={ACCENT_THEME_BY_PROFILE[currentProfile] || DEFAULT_ACCENT_THEME}
                  />
                  </div>
                  </div>
                  );
                })}          {(() => {
  const aiItems = plan.flatMap(m => m.items
    .filter(i => i.aiAdded)
    .map(i => ({ ...i, mealId: m.id, mealName: m.name }))
  );
  if (!aiItems.length) return null;
  return (
    <div className="bg-violet-50 rounded-xl border border-violet-200 p-3 mt-2">
      <div className="text-[10px] font-bold uppercase tracking-widest text-violet-600 mb-2">✨ Ajouts hors plan</div>
      <div className="space-y-1">
        {aiItems.map((item) => {
          const key = `${item.mealId}-${item.id}`;
          const s = status[key];
          const origGrams = parseGrams(item.qty);
          const rq = realQty[key];
          return (
            <div key={item.id}>
              <div
                role="button"
                tabIndex={0}
                onClick={() => toggleItem(item.mealId, item.id)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleItem(item.mealId, item.id); } }}
                className={`cursor-pointer w-full text-left flex items-center gap-2.5 p-2.5 rounded-lg transition-all ${
                  s === 'done' ? 'bg-violet-100 border border-violet-300' :
                  s === 'skip' ? 'bg-slate-100 border border-slate-200 opacity-60' :
                  'bg-white/80 border border-violet-100 hover:bg-violet-50'
                }`}
              >
                <div className={`w-5 h-5 rounded flex items-center justify-center flex-shrink-0 ${
                  s === 'done' ? 'bg-violet-500 text-white' :
                  s === 'skip' ? 'bg-slate-400 text-white' :
                  'border-2 border-violet-300'
                }`}>
                  {s === 'done' && <Check size={11} />}
                  {s === 'skip' && <X size={11} />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className={`text-sm font-medium flex items-center gap-1.5 flex-wrap ${s === 'skip' ? 'line-through text-slate-400' : 'text-slate-800'}`}>
                    {item.name}
                    {item.qty && <span className="text-slate-500 font-normal">· {item.qty}</span>}
                    <span className="text-[9px] bg-violet-100 text-violet-700 px-1.5 py-0.5 rounded-full font-bold">{item.manualAdded ? 'Manuel' : 'IA'}</span>
                  </div>
                  <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                    {item.cal} kcal · P{item.p} · G{item.g} · L{item.l}
                  </div>
                  <div className="text-[9px] text-violet-400 mt-0.5">{item.mealName}</div>
                </div>
              </div>
              {/* Réel grammage pour aiAdded */}
              {s === 'done' && origGrams !== null && (
                <div
                  className="flex items-center gap-2 px-3 py-1.5 bg-violet-50 border-t border-violet-100 rounded-b-lg"
                  onClick={e => e.stopPropagation()}
                >
                  <span className="text-[11px] text-violet-700 font-semibold">Réel :</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    defaultValue={rq ?? origGrams ?? ''}
                    onFocus={e => e.target.select()}
                    onChange={e => {
                      const v = parseFloat(e.target.value);
                      if (!isNaN(v) && v > 0) setRealQtyHandler(item.mealId, item.id, v);
                    }}
                    className="w-16 text-center text-sm font-bold text-violet-800 bg-white border border-violet-300 rounded-md px-1.5 py-0.5 focus:outline-none focus:ring-1 focus:ring-violet-400"
                  />
                  <span className="text-[11px] text-violet-600">g</span>
                  {rq !== undefined && rq !== origGrams && (
                    <span className="text-[10px] text-violet-500 font-medium">
                      ({rq > origGrams ? '+' : ''}{Math.round(rq - origGrams)}g vs plan)
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
})()}
              </div>
    
            
        </div>
        </Fragment>)}

        {/* DASHBOARD (analyse IA) : uniquement pour la journée en cours */}
        <div className="bg-white rounded-3xl shadow-sm border border-stone-200 p-4 sm:p-6 mb-4" style={pastDay ? { display: 'none' } : undefined}>
          <div className="mb-5">
            <h2 className="font-display text-xl font-semibold text-stone-900">
              Analyse de ta journée <span className="font-sans text-sm font-medium text-stone-500">· {user.modeLabel}</span>
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">{subtitle}</p>
          </div>

          {modeCarryover && (
            <div className="mb-4 rounded-2xl border border-violet-200 bg-violet-50 p-3.5">
              <div className="flex items-start gap-2.5">
                <Repeat size={17} className="mt-0.5 shrink-0 text-violet-600" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-violet-900">
                    Journée adaptée depuis le mode {modeCarryover.fromModeLabel || modeCarryover.fromModeId}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-violet-700">
                    {Math.round(modeCarryover.totalCal ?? modeCarryover.cal ?? 0)} kcal déjà consommées conservées. Les valeurs restantes ci-dessus sont recalculées gratuitement selon le mode {user.modeLabel}.
                  </p>
                  {modeCarryover.matchedItems > 0 && (
                    <p className="mt-1.5 text-xs font-semibold text-emerald-700">
                      ✓ {modeCarryover.matchedItems} aliment{modeCarryover.matchedItems > 1 ? 's' : ''} identique{modeCarryover.matchedItems > 1 ? 's' : ''} automatiquement coché{modeCarryover.matchedItems > 1 ? 's' : ''} dans le nouveau plan.
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={optimizeRemainingAfterModeSwitch}
                    disabled={!canAnalyze}
                    className="mt-2 inline-flex min-h-9 items-center gap-1.5 px-0 py-1 text-[11px] font-medium text-stone-500 underline decoration-stone-300 underline-offset-2 transition active:text-stone-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {insightLoading ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                    Ajuster aussi avec l’IA (facultatif)
                  </button>
                </div>
              </div>
            </div>
          )}

          {hours >= 17 && remaining.cal >= 150 && (
            <RemainingDayCard
              remaining={remaining}
              preferences={recipePreferences}
              mealLabel={[...plan].reverse().find(m => !m.conditional)?.name}
              onUseRecipe={previewMode ? null : applyRemainingRecipe}
            />
          )}

          <div className="mb-4">
            <button
              data-tour="analyze"
              onClick={() => generateInsight()}
              disabled={!canAnalyze}
              className={`w-full font-bold text-sm py-3 px-4 rounded-xl flex items-center justify-center gap-2 transition-all ${
                canAnalyze
                  ? 'bg-stone-900 text-white shadow-sm active:bg-stone-800'
                  : 'bg-stone-200 text-stone-400 cursor-not-allowed'
              }`}
            >
              {insightLoading ? (
                <><Loader2 size={16} className="animate-spin" /> Analyse en cours...</>
              ) : isRateLimited ? (
                <><Loader2 size={16} /> Attends {rateLimitWait}s</>
              ) : (
                <>
                  <Brain size={16} />
                  {insight ? (stateChanged ? `Actualiser (${changesSinceAnalysis} changement${changesSinceAnalysis > 1 ? 's' : ''})` : 'Analyse à jour') : `Analyser la journée de ${user.name}`}
                </>
              )}
            </button>
            <CreditsBadge status={aiCredits.status} onOpen={() => setCreditsModal('manual')} />
          </div>
          <PaymentNotice notice={aiCredits.paymentNotice} onClose={aiCredits.clearPaymentNotice} />

          {insightError && (
            <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-3 flex items-start gap-2">
              <AlertCircle size={14} className="text-red-600 mt-0.5 flex-shrink-0" />
              <div className="text-xs flex-1 min-w-0">
                <span className="font-semibold text-red-700 break-words">{insightError}</span>
                {lastAiRequestRef.current && !insightLoading && (
                  <button
                    type="button"
                    onClick={() => {
                      const failedRequest = lastAiRequestRef.current;
                      setInsightError(null);
                      generateInsight(failedRequest.userQuestion, failedRequest.options);
                    }}
                    className="mt-2 block min-h-9 rounded-lg bg-red-600 px-3 font-bold text-white active:bg-red-700"
                  >
                    Réessayer l’analyse
                  </button>
                )}
              </div>
              <button onClick={() => setInsightError(null)} className="text-red-400 hover:text-red-600 flex-shrink-0">
                <X size={14} />
              </button>
            </div>
          )}

          <div className="flex border-b border-slate-200 mb-4">
            <TabBtn active={tab === 'bilan'} onClick={() => setTab('bilan')} badge={observationsCount}>Bilan IA</TabBtn>
            <TabBtn active={tab === 'plan'} onClick={() => setTab('plan')} badge={pendingActions}>Adaptations</TabBtn>
          </div>

          <div className="min-h-[140px]">
            {tab === 'bilan' && (() => {
              if (insightLoading && !insight) {
                return <div className="space-y-2">{[1,2,3].map(i => <div key={i} className="bg-slate-100 rounded-xl h-14 animate-pulse" />)}</div>;
              }
              if (!insight) {
                return (
                  <div className="text-center py-8">
                    <p className="text-sm text-slate-600 font-medium">Aucune analyse pour {user.name}</p>
                    <p className="text-xs text-slate-400 mt-1">Coche tes repas, puis clique sur "Analyser"</p>
                  </div>
                );
              }
              const isAlternativeRequest = insight.question?.startsWith('Je refuse ta proposition de');
              return (
                <div className="space-y-3">
                  {isAlternativeRequest ? (
                    <div className="bg-violet-100 border-l-4 border-violet-500 rounded-xl px-3 py-2.5">
                      <div className="flex items-center gap-1.5 font-bold text-violet-800 text-sm">
                        <RotateCcw size={14} className="flex-shrink-0" />
                        Alternative à ta demande
                      </div>
                      <div className="text-xs text-violet-700 mt-1 italic leading-relaxed">{insight.question}</div>
                      <div className="text-[10px] text-violet-600 mt-1.5 italic">→ Va dans l'onglet <span className="font-bold">Adaptations</span> pour voir la nouvelle proposition</div>
                    </div>
                  ) : insight.question && (
                    <div className="bg-violet-50 border border-violet-100 rounded-xl px-3 py-2 flex items-start gap-2">
                      <MessageCircle size={13} className="text-violet-500 mt-0.5 flex-shrink-0" />
                      <div className="text-xs text-violet-800 italic">"{insight.question}"</div>
                    </div>
                  )}
                  {insight.autoApplied && (
                    <div className="bg-emerald-50 border-l-4 border-emerald-500 rounded-xl px-3 py-2.5">
                      <div className="flex items-center gap-1.5 font-bold text-emerald-800 text-sm">
                        <CheckCircle2 size={15} className="flex-shrink-0" />
                        {insight.autoApplied.count} action{insight.autoApplied.count > 1 ? 's' : ''} appliquée{insight.autoApplied.count > 1 ? 's' : ''} automatiquement
                      </div>
                      <div className="text-xs text-emerald-700 mt-1 flex flex-wrap gap-x-3 gap-y-0.5 font-mono">
                        <span>{insight.autoApplied.impact.cal >= 0 ? '+' : ''}{insight.autoApplied.impact.cal.toFixed(0)} kcal</span>
                        <span>{insight.autoApplied.impact.p >= 0 ? '+' : ''}{insight.autoApplied.impact.p.toFixed(1)} g P</span>
                        <span>{insight.autoApplied.impact.g >= 0 ? '+' : ''}{insight.autoApplied.impact.g.toFixed(1)} g G</span>
                        <span>{insight.autoApplied.impact.l >= 0 ? '+' : ''}{insight.autoApplied.impact.l.toFixed(1)} g L</span>
                      </div>
                      <div className="text-[10px] text-emerald-600 mt-1 italic">Bulles macros mises à jour ✓</div>
                    </div>
                  )}
                  {insight.headline && (
                    <div>
                      <h3 className="font-bold text-slate-800 text-base leading-tight">{insight.headline}</h3>
                      {insight.summary && <p className="text-sm text-slate-600 leading-relaxed mt-1">{insight.summary}</p>}
                    </div>
                  )}
                  {insight.observations?.length > 0 ? (
                    <div className="space-y-2">
                      {insight.observations.map((o, i) => <ObservationCard key={i} severity={o.severity} title={o.title} description={o.description} />)}
                    </div>
                  ) : (
                    <div className="text-center py-4 text-sm text-slate-400">Aucune observation</div>
                  )}
                </div>
              );
            })()}

            {tab === 'plan' && (
              <div className="space-y-4">
                {insight?.question?.startsWith('Je refuse ta proposition de') && (
                  <div className="bg-violet-100 border-l-4 border-violet-500 rounded-xl px-3 py-2.5">
                    <div className="flex items-center gap-1.5 font-bold text-violet-800 text-sm">
                      <RotateCcw size={14} className="flex-shrink-0" />
                      Nouvelle proposition (alternative)
                    </div>
                    <div className="text-[11px] text-violet-700 mt-1 italic leading-relaxed">L'IA a proposé une alternative à ta demande précédente — voir ci-dessous</div>
                  </div>
                )}
                {insight?.actions?.filter(a => a.applied !== 'duplicate').length > 0 ? (
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-2">Propositions de l'IA</div>
                    <div className="space-y-2">
                      {insight.actions.map((a, i) => a.applied === 'duplicate' ? null : (
                        <ActionProposalCard key={i} action={a} idx={i} plan={plan} remaining={remaining} onApply={applyAction} onRefuse={refuseAction} onAlternative={requestAlternative} />
                      ))}
                    </div>
                  </div>
                ) : insight ? (
                  <div className="text-center py-4 text-sm text-slate-400">Aucune proposition d'ajustement</div>
                ) : null}

                {remainingItems.length > 0 && (
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-2">Reste à manger</div>
                    <div className="space-y-1.5">
                      {remainingItems.map(m => (
                        <div key={m.id} className="bg-slate-50 rounded-lg p-2.5">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-base">{m.icon}</span>
                            <span className="text-xs font-bold text-slate-700">{m.name}</span>
                            <span className="text-[10px] text-slate-400 ml-auto">{m.pendingItems.length} item{m.pendingItems.length > 1 ? 's' : ''}</span>
                          </div>
                          <div className="text-[11px] text-slate-600 leading-relaxed">
                            {m.pendingItems.map(i => `${i.name}${i.qty ? ` ${i.qty}` : ''}`).join(' · ')}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {remainingItems.length === 0 && (!insight?.actions || insight.actions.length === 0) && (
                  <div className="text-center py-8">
                    <div className="text-3xl mb-2">🎉</div>
                    <p className="text-sm text-slate-600 font-medium">Tout est géré pour aujourd'hui</p>
                  </div>
                )}
              </div>
            )}
          </div>

          {insight && (
            <div className="flex items-center justify-between mt-4 pt-3 border-t border-slate-100">
              <div className="text-[10px] text-slate-400 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                Analysé à {new Date(insight.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
              </div>
              {stateChanged && (
                <span className="text-[10px] text-amber-600 font-semibold">⚠ {changesSinceAnalysis} modif. depuis</span>
              )}
              {voiceOutputSupported && (
                <button type="button" onClick={toggleInsightSpeech} className="ml-auto flex min-h-10 items-center gap-1.5 rounded-xl bg-violet-50 px-3 text-xs font-bold text-violet-700 active:bg-violet-100" title="Lire l’analyse à voix haute">
                  {isSpeaking ? <VolumeX size={15} /> : <Volume2 size={15} />}
                  {isSpeaking ? 'Arrêter' : 'Écouter'}
                </button>
              )}
            </div>
          )}

          <div className="mt-4 pt-4 border-t border-slate-100">
            <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2 flex items-center gap-1.5">
              <MessageCircle size={11} /> Pose une question à ton coach
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={toggleVoiceInput}
                disabled={!canAnalyze}
                className={`min-h-12 min-w-12 rounded-xl border flex items-center justify-center transition-all disabled:opacity-30 ${isListening ? 'border-red-300 bg-red-50 text-red-600 animate-pulse' : 'border-violet-200 bg-violet-50 text-violet-700 active:bg-violet-100'}`}
                aria-label={isListening ? 'Arrêter la dictée' : 'Dicter une question'}
                title={voiceInputSupported ? 'Dicter sans utiliser de token audio OpenAI' : 'Utilise le micro du clavier'}
              >
                {isListening ? <MicOff size={19} /> : <Mic size={19} />}
              </button>
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && sendChat()}
                placeholder={'Ex : "J’ai sauté mon goûter"'}
                className="min-w-0 flex-1 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-base focus:outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                disabled={!canAnalyze}
              />
              <button
                onClick={sendChat}
                disabled={!canAnalyze || !chatInput.trim()}
                className="min-h-12 min-w-12 bg-slate-900 active:bg-slate-800 disabled:opacity-30 text-white px-3 py-2.5 rounded-xl flex items-center justify-center"
              >
                {insightLoading ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
              </button>
            </div>
            {isListening && <p className="mt-2 text-xs font-semibold text-red-600">● J’écoute… parle naturellement, puis vérifie le texte avant l’envoi.</p>}
            {voiceError && <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-2 text-xs text-amber-700">{voiceError}</p>}
            <p className="mt-2 text-[10px] text-slate-400">La dictée reste côté navigateur : aucun token audio OpenAI.</p>
          </div>
        </div>

        <div className="text-center text-[10px] text-slate-400 py-4">
          Reset auto à minuit · Cible {user.name} : {target.cal.toFixed(0)} kcal · {target.p.toFixed(0)}g P · {target.g.toFixed(0)}g G · {target.l.toFixed(0)}g L
        </div>
      </div>

      </div>{/* end journal */}

      {/* Additional sections : même largeur que le Journal (lisible sur grand écran) */}
      <div className="mx-auto max-w-3xl">
      {activeSection === 'plan' && (
        <div className="pt-2"><PlanAlimView currentProfile={currentProfile} currentModeId={currentMode} preferences={recipePreferences} onUseRecipe={applyRecipeToMeal} questionnaire={questionnaire} livePlan={plan} liveStatus={status} liveRealQty={realQty} consumed={consumed} target={target} remaining={remaining} onMealState={setMealState} weekStorageKey={`week-plan-${session?.user?.id || 'local'}-${currentProfile}`} onOpenWeek={() => { setActiveSection('semaine'); window.scrollTo({ top: 0 }); }} planReasons={currentProfile === accountProfileId ? nutritionProfile?.calibration_json?.planReasons : null} complementCard={currentProfile === accountProfileId && (showComplementCard || (ownProfile && onProfileUpdate && nutritionProfile?.questionnaire_json)) ? <div className="space-y-2">{showComplementCard && <HormoneComplementCard sex={nutritionProfile?.questionnaire_json?.sex} onOpen={() => setComplementOpen(true)} />}{ownProfile && onProfileUpdate && <PlanUpdateNotice profile={nutritionProfile} onSaved={saved => onProfileUpdate?.(saved)} />}{ownProfile && onProfileUpdate && nutritionProfile?.questionnaire_json && <PlanFeedbackCard profile={nutritionProfile} onOpen={() => setFeedbackOpen(true)} />}{ownProfile && onProfileUpdate && nutritionProfile?.questionnaire_json && <GoalReviewCard profile={nutritionProfile} onOpen={() => setGoalReviewOpen(true)} />}</div> : null} onEditReasons={ownProfile && onProfileUpdate && currentProfile === accountProfileId ? () => setComplementOpen(true) : null} /></div>
      )}
      {activeSection === 'semaine' && (
        <div className="pt-2"><WeekView currentProfile={currentProfile} currentModeId={currentMode} preferences={recipePreferences} weekStorageKey={`week-plan-${session?.user?.id || 'local'}-${currentProfile}`} onHelp={() => setBatchTourOpen(true)} defaultModeForDay={cycleQuestionnaire && nutritionProfile?.plan_modes_json?.cycle && currentProfile === accountProfileId ? day => (suggestsCycleMode(cycleInfo({ lastStart: readCycleStart(session?.user?.id, cycleQuestionnaire), length: cycleLengthOf(cycleQuestionnaire), today: day })) ? 'cycle' : null) : null} /></div>
      )}
      {activeSection === 'recettes' && (
        <RecipeCalculator plan={plan} basePlan={basePlan} status={status} consumed={consumed} dayTarget={target} preferences={recipePreferences} onUseRecipe={applyRecipeToMeal} />
      )}
      {activeSection === 'suivi' && (
        <div className="pt-2"><SuiviView profileId={currentProfile} suiviData={suiviData} onUpdateSuivi={updateSuivi} adherence={adherenceHistory} adherenceLoading={historyLoading} /></div>
      )}
      {activeSection === 'mesures' && (
        <div className="pt-2"><MesuresView profileId={currentProfile} mesuresData={mesuresData} onUpdateMesures={updateMesures} captureRequest={measurementCaptureRequest} onMeasurementCaptured={() => setMeasurementCaptureRequest(null)} progressReport={progressReport} /></div>
      )}
      {activeSection === 'settings' && (
        previewMode
          ? <div className="rounded-2xl border border-violet-200 bg-white p-5 text-center shadow-sm"><h2 className="font-black text-slate-900">Réglages du prospect</h2><p className="mt-2 text-sm text-slate-600">Les réglages de compte sont volontairement désactivés dans l’aperçu pour protéger ton compte coach.</p><button type="button" onClick={onExitPreview} className="mt-4 min-h-12 w-full rounded-xl bg-violet-600 px-4 font-black text-white">Retour à mon compte Luca</button></div>
          : <AccountSettings session={session} profileName={BASE_PROFILE[accountProfileId]?.name} syncState={syncState} onSignOut={handleSignOut} signingOut={signingOut} isCoach={accessContext?.is_coach} onOpenCoach={() => setActiveSection('coach')} onOpenCredits={() => { aiCredits.refresh(); setCreditsModal('manual'); }} onOpenTour={() => setTourOpen(true)} reminders={session?.user?.id ? <RemindersCard userId={session.user.id} weighDays={reminderWeighDays || undefined} /> : null} />
      )}
      {activeSection === 'coach' && accessContext?.is_coach && (
        <CoachDashboard onBack={() => setActiveSection('settings')} />
      )}
      </div>
      <CreditsModal open={Boolean(creditsModal)} reason={creditsModal} status={aiCredits.status} onClose={() => setCreditsModal(null)} />
      {scannerTarget && (
        <RealtimeScanner
          mealId={scannerTarget.mealId}
          mealName={scannerTarget.mealName}
          initialStream={scannerTarget.stream}
          onAdd={item => {
            addManualFood(scannerTarget.mealId, item, parseGrams(item.qty) || 100);
            setScannerTarget(null);
          }}
          onClose={() => setScannerTarget(null)}
        />
      )}
      {weighInReminder && cloudReady && !reminderAcknowledged && (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-950/55 p-3 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="weigh-in-reminder-title">
          <div className="w-full max-w-md rounded-3xl border border-violet-100 bg-white p-5 shadow-2xl">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-100 text-2xl">⚖️</div>
            <p className="mt-4 text-xs font-black uppercase tracking-[.18em] text-violet-600">Rappel pour demain</p>
            <h2 id="weigh-in-reminder-title" className="mt-1 text-xl font-black text-slate-950">Demain {weighInReminder.dayLabel}, pesée de calibration</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">Au réveil, va aux toilettes puis pèse-toi <strong>à jeun, avant de boire ou manger</strong>, avec la même balance au même endroit, sur un sol dur et avec une tenue comparable.</p>
            <div className="mt-4 rounded-2xl bg-slate-50 p-4 text-xs leading-relaxed text-slate-600"><strong>Important :</strong> note simplement le résultat dans “Mesures”. Une valeur isolée ne change jamais ton plan ; seule la tendance des moyennes compte.</div>
            <button type="button" onClick={() => updateSuivi(currentProfile, today(), { ...(suiviData[currentProfile]?.[today()] || {}), weighInReminderDate: weighInReminder.dateKey })} className="mt-5 min-h-12 w-full rounded-2xl bg-violet-600 px-5 font-black text-white shadow-lg shadow-violet-200 active:bg-violet-700">J’ai compris, je le ferai demain</button>
          </div>
        </div>
      )}
      {pendingAiHealthRequest && (
        <div className="fixed inset-0 z-[95] flex items-end justify-center bg-slate-950/55 p-3 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="ai-health-consent-title">
          <div className="w-full max-w-md rounded-3xl border border-blue-100 bg-white p-5 shadow-2xl">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-2xl">🛡️</div>
            <p className="mt-4 text-xs font-black uppercase tracking-[.18em] text-blue-600">Avant l’analyse IA</p>
            <h2 id="ai-health-consent-title" className="mt-1 text-xl font-black text-slate-950">Prendre en compte ton contexte déclaré ?</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">Avec ton accord, l’analyse recevra uniquement tes <strong>allergies, exclusions, informations santé/traitements et digestion</strong>. Cela aide à éviter les conseils inadaptés. Aucune mensuration n’est envoyée.</p>
            <p className="mt-3 rounded-2xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">L’IA ne pose pas de diagnostic, ne remplace pas un médecin et doit conseiller un avis professionnel lorsqu’une situation n’a jamais été évaluée.</p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <button type="button" onClick={() => answerAiHealthConsent(false)} className="min-h-12 rounded-2xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-600">Analyser sans ces données</button>
              <button type="button" onClick={() => answerAiHealthConsent(true)} className="min-h-12 rounded-2xl bg-blue-600 px-3 text-sm font-black text-white shadow-lg shadow-blue-200">J’autorise et j’analyse</button>
            </div>
          </div>
        </div>
      )}
      <AnnouncementModal
        todayKey={journalDayKey}
        stage={progression?.level?.world?.stage || 0}
        onOpenSection={section => { setActiveSection(section); window.scrollTo({ top: 0 }); }}
        blocked={Boolean(previewMode || (weighInReminder && cloudReady && !reminderAcknowledged) || pendingAiHealthRequest || scannerTarget || showAdmin || !cloudReady || tourOpen || batchTourOpen || journeyOpen)}
      />
      <DailyTipModal
        questionnaire={questionnaire}
        dateKey={journalDayKey}
        blocked={Boolean(nextAnnouncement({ seen: readSeenAnnouncements(), todayKey: journalDayKey }) || (weighInReminder && cloudReady && !reminderAcknowledged) || pendingAiHealthRequest || scannerTarget || showAdmin || !cloudReady || tourOpen || batchTourOpen || journeyOpen)}
      />
      <JourneySheet progression={progression} open={journeyOpen} onClose={() => setJourneyOpen(false)} hidden={journeyHidden} onToggleHidden={toggleJourneyHidden} />
      <JourneyCelebration
        progression={cloudReady && historyLoaded ? progression : null}
        todayKey={journalDayKey}
        blocked={Boolean(tourOpen || journeyOpen || scannerTarget || pendingAiHealthRequest || (weighInReminder && !reminderAcknowledged))}
      />
      {feedbackOpen && nutritionProfile && (
        <PlanFeedback profile={nutritionProfile} onClose={() => setFeedbackOpen(false)} onSaved={saved => onProfileUpdate?.(saved)} />
      )}
      {goalReviewOpen && nutritionProfile && (
        <GoalReview profile={nutritionProfile} onClose={() => setGoalReviewOpen(false)} onSaved={saved => { setGoalReviewOpen(false); onProfileUpdate?.(saved); }} />
      )}
      {complementOpen && nutritionProfile && (
        <HormoneComplement profile={nutritionProfile} onClose={() => setComplementOpen(false)} onSaved={saved => { setComplementOpen(false); onProfileUpdate?.(saved); }} />
      )}
      <GuidedTour
        open={batchTourOpen}
        steps={BATCH_TOUR_STEPS}
        onClose={() => { setBatchTourOpen(false); try { localStorage.setItem(BATCH_TOUR_KEY, '1'); } catch {} }}
        stage={progression?.level?.world?.stage || 0}
        onBeforeStart={() => { setActiveSection('semaine'); window.scrollTo({ top: 0 }); }}
      />
      <GuidedTour
        open={tourOpen}
        onClose={closeTour}
        firstName={BASE_PROFILE[accountProfileId]?.name}
        modes={(MODES_BY_PROFILE[currentProfile] || []).map(mode => mode.label)}
        weighInLabels={prospectPhase?.weighInLabels}
        stage={progression?.level?.world?.stage || 0}
        onBeforeStart={() => { setJourneyOpen(false); if (pastDay) closePastDay(); setActiveSection('journal'); }}
      />
      <BottomNav active={activeSection} onChange={setActiveSection} />
      {showAdmin && (
        <AdminPanel
          profiles={[accountProfileId]}
          onClose={() => setShowAdmin(false)}
          onSavePlan={handleAdminSavePlan}
        />
      )}
    </div>
  );
}
