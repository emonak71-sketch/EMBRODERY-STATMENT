
// Import supabaseUrl directly to fix protected property access error
import { supabase, supabaseUrl, supabaseAnonKey } from './supabaseClient';
import { createClient } from '@supabase/supabase-js';
import { Party, Transaction } from '../types';
import type { TransactionSaveResult } from './transactionRules';

const isConfigured = () => {
  return !supabaseUrl.includes('placeholder-project.supabase.co');
};

const handleDbError = (error: any, context: string) => {
  console.error(`Database Error [${context}]:`, error);
  const msg = error.message?.toLowerCase() || "";
  
  if (msg.includes("column") && msg.includes("not exist")) {
    const columnName = msg.split("'")[1] || "unknown";
    alert(`Database Schema Error!\n\nThe column '${columnName}' is missing in your database.\n\nPlease go to Supabase SQL Editor and run the migration script provided.`);
  } else {
    alert(`Error ${context}: ${error.message || 'Unknown database error'}`);
  }
  return error;
};

const invokeAppLock = async (payload: Record<string, unknown>) => {
  const { data, error } = await supabase.functions.invoke('app-lock', { body: payload });
  if (error) {
    let message = error.message || 'App Lock request failed.';
    const context = (error as any).context;
    if (context && typeof context.json === 'function') {
      try {
        const responseBody = await context.json();
        if (typeof responseBody?.error === 'string') message = responseBody.error;
      } catch { /* Keep the SDK error message. */ }
    }
    throw new Error(message);
  }
  if (data?.ok === false) throw new Error(data.error || 'App Lock request failed.');
  return data as Record<string, unknown>;
};

export const dbService = {
  login: async (email: string, pass: string) => {
    if (!isConfigured()) return { success: false, message: 'Supabase ব্যাকএন্ড কনফিগার করা নেই।' };
    // Validate credentials in an isolated client. The app receives a session only
    // after the email code is verified on the main client.
    const verifier = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });
    const { error } = await verifier.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: pass });
    if (error) {
      let msg = error.message;
      if (error.message.includes('Invalid login credentials')) {
        msg = 'ইমেইল বা পাসওয়ার্ড ভুল হয়েছে। সঠিক তথ্য দিয়ে চেষ্টা করুন।';
      } else if (error.message.includes('Email not confirmed')) {
        msg = 'আপনার ইমেইল যাচাই হয়নি। Gmail-এ পাঠানো কোড দিয়ে Signup verification সম্পন্ন করুন।';
      }
      return { success: false, message: msg };
    }
    await verifier.auth.signOut({ scope: 'local' });
    return await dbService.sendLoginCode(email);
  },

  sendLoginCode: async (email: string) => {
    if (!isConfigured()) return { success: false, message: 'SUPABASE_NOT_CONFIGURED' };
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim().toLowerCase(), options: { shouldCreateUser: false }
    });
    if (error) return { success: false, message: 'LOGIN_CODE_SEND_FAILED' };
    return { success: true, requiresVerification: true };
  },

  verifyLoginCode: async (email: string, token: string) => {
    if (!isConfigured() || !/^\d{8}$/.test(token)) return { success: false, message: 'LOGIN_CODE_INVALID' };
    const { data, error } = await supabase.auth.verifyOtp({
      email: email.trim().toLowerCase(), token, type: 'email'
    });
    return data.session && !error
      ? { success: true }
      : { success: false, message: 'LOGIN_CODE_INVALID' };
  },
  
  signup: async (email: string, pass: string, businessName: string) => {
    if (!isConfigured()) return { success: false, message: 'Supabase ব্যাকএন্ড কনফিগার করা নেই।' };
    const cleanEmail = email.trim().toLowerCase();
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password: pass,
      options: { data: { business_name: businessName } }
    });
    if (error) {
      const lowerMessage = error.message?.toLowerCase() || '';
      let msg = error.message;
      if (error.code === 'user_already_exists' || lowerMessage.includes('already registered') || lowerMessage.includes('already exists')) {
        msg = 'এই Gmail দিয়ে ইতোমধ্যে একটি অ্যাকাউন্ট আছে। লগ-ইন করুন অথবা পাসওয়ার্ড ভুলে গেলে Forgot Password ব্যবহার করুন।';
      } else if (lowerMessage.includes('password')) {
        msg = 'পাসওয়ার্ড অন্তত ৮ অক্ষরের হতে হবে।';
      } else if (lowerMessage.includes('rate limit')) {
        msg = 'অনেকবার OTP চাওয়া হয়েছে। কিছুক্ষণ অপেক্ষা করে আবার চেষ্টা করুন।';
      }
      return { success: false, message: msg };
    }

    if (!data.user) {
      return { success: false, message: 'অ্যাকাউন্ট তৈরি করা যায়নি। আবার চেষ্টা করুন।' };
    }

    // Supabase deliberately returns an empty identities array for an existing email
    // in some confirmation-enabled signup flows to avoid revealing account details.
    if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return { success: false, message: 'এই Gmail দিয়ে ইতোমধ্যে একটি অ্যাকাউন্ট আছে। লগ-ইন করুন অথবা Forgot Password ব্যবহার করুন।' };
    }

    // A session returned directly from signUp means email confirmation is
    // disabled (or an auto-confirm trigger is still active). Never silently
    // bypass the product's required eight-digit Gmail verification step.
    if (data.session) {
      await supabase.auth.signOut({ scope: 'local' });
      return { success: false, message: 'EMAIL_CONFIRMATION_REQUIRED' };
    }

    return {
      success: true,
      requiresVerification: true,
      user: { id: data.user.id, email: data.user.email!, business_name: businessName },
      message: 'আপনার Gmail-এ ৮ সংখ্যার যাচাইকরণ কোড পাঠানো হয়েছে। অ্যাকাউন্ট চালু করতে কোডটি লিখুন।'
    };
  },

  verifySignupCode: async (email: string, token: string) => {
    if (!isConfigured()) return { success: false, message: 'Supabase ব্যাকএন্ড কনফিগার করা নেই।' };
    const cleanEmail = email.trim().toLowerCase();
    const cleanToken = token.replace(/\D/g, '');
    if (!/^\d{8}$/.test(cleanToken)) {
      return { success: false, message: 'ইমেইলে পাওয়া সঠিক ৮ সংখ্যার কোডটি লিখুন।' };
    }
    const { data, error } = await supabase.auth.verifyOtp({
      email: cleanEmail,
      token: cleanToken,
      type: 'email'
    });
    if (error) {
      console.error('Signup OTP verification failed:', error);
      return { success: false, message: 'কোডটি ভুল অথবা মেয়াদ শেষ হয়েছে। নতুন কোড নিন।' };
    }
    if (!data.session || !data.user) {
      return { success: false, message: 'ইমেইল যাচাই সম্পন্ন হয়নি। আবার কোডটি যাচাই করুন।' };
    }
    return { success: true, message: 'ইমেইল যাচাই সফল হয়েছে। আপনার অ্যাকাউন্টে প্রবেশ করা হচ্ছে।' };
  },

  resendSignupCode: async (email: string) => {
    if (!isConfigured()) return { success: false, message: 'Supabase ব্যাকএন্ড কনফিগার করা নেই।' };
    const cleanEmail = email.trim().toLowerCase();
    const { error } = await supabase.auth.resend({ type: 'signup', email: cleanEmail });
    if (error) {
      console.error('Signup OTP resend failed:', error);
      return { success: false, message: 'নতুন OTP পাঠানো যায়নি। কিছুক্ষণ অপেক্ষা করে আবার চেষ্টা করুন।' };
    }
    return { success: true, message: 'আপনার Gmail-এ নতুন ৮ সংখ্যার যাচাইকরণ কোড পাঠানো হয়েছে।' };
  },

  updateProfile: async (email: string, businessName: string) => {
    if (!isConfigured()) throw new Error('Supabase not configured');
    const { data, error } = await supabase.auth.updateUser({ email, data: { business_name: businessName } });
    if (error) throw error;
    return { id: data.user.id, email: data.user.email!, business_name: data.user.user_metadata?.business_name || businessName };
  },

  logout: async () => { if (isConfigured()) await supabase.auth.signOut({ scope: 'local' }); },

  getInitialData: async () => {
    if (!isConfigured()) return { parties: [], transactions: [], products: [], expenses: [], sales: [] };
    try {
      const [parties, txs, products, expenses, sales] = await Promise.all([
        supabase.from('Parties').select('*'),
        supabase.from('Transactions').select('*').order('date', { ascending: true }),
        supabase.from('Products').select('*'),
        supabase.from('Expenses').select('*'),
        supabase.from('Sales').select('*'),
      ]);
      return { parties: parties.data || [], transactions: txs.data || [], products: products.data || [], expenses: expenses.data || [], sales: sales.data || [] };
    } catch (err) { return { parties: [], transactions: [], products: [], expenses: [], sales: [] }; }
  },

  getStatementExportData: async () => {
    const {data:{session},error:sessionError}=await supabase.auth.getSession();
    if(sessionError||!session?.user?.id)throw new Error('Sign in again to export statements.');
    const uid=session.user.id;
    const readPages=async(table:'Parties'|'Transactions')=>{
      const rows:any[]=[];
      for(let offset=0;;){
        const {data,error}=await supabase.from(table).select('*').eq('user_id',uid)
          .order('id',{ascending:true}).range(offset,offset+499);
        if(error)throw error;
        if(!data?.length)break;
        rows.push(...data);offset+=data.length;
      }
      return rows;
    };
    const [parties,transactions]=await Promise.all([readPages('Parties'),readPages('Transactions')]);
    return {parties:parties as Party[],transactions:transactions as Transaction[]};
  },

  addParty: async (party: Omit<Party, 'id' | 'created_at'>) => {
    const { data: { session } } = await supabase.auth.getSession();
    const userId = session?.user?.id;
    const payload = userId ? { ...party, user_id: userId } : party;
    const { data, error } = await supabase.from('Parties').insert([payload]).select();
    if (error) throw handleDbError(error, 'adding party');
    return data?.[0];
  },

  updateParty: async (id: string, updates: Partial<Party>) => {
    const { data, error } = await supabase.from('Parties').update(updates).eq('id', id).select();
    if (error) throw handleDbError(error, 'updating party');
    return data?.[0];
  },

  deleteParty: async (id: string) => {
    const { error } = await supabase.from('Parties').delete().eq('id', id);
    if (error) throw handleDbError(error, 'deleting party');
    return true;
  },

  addTransaction: async (tx: Omit<Transaction, 'id' | 'created_at'>, confirmDuplicatePayment: boolean): Promise<TransactionSaveResult> => {
    const payload = {
      party_id: tx.party_id,
      date: tx.date,
      bill_no: tx.bill_no,
      details: tx.details,
      pcs: tx.pcs || 0,
      rate: tx.rate || 0,
      credit: tx.credit || 0,
      payment: tx.payment || 0
    };
    const { data, error } = await supabase.rpc('add_statement_transaction', {
      entry: payload,
      confirm_duplicate_payment: confirmDuplicatePayment,
    });
    if (error) throw handleDbError(error, 'adding transaction');
    return data as TransactionSaveResult;
  },

  updateTransaction: async (id: string, updates: Partial<Transaction>) => {
    const { data, error } = await supabase.from('Transactions').update(updates).eq('id', id).select();
    if (error) throw handleDbError(error, 'updating transaction');
    return data?.[0];
  },

  deleteTransaction: async (id: string) => {
    const { error } = await supabase.from('Transactions').delete().eq('id', id);
    if (error) throw handleDbError(error, 'deleting transaction');
    return true;
  },
  

  // Subscription billing: client access is read-only; checkout and paid-status updates are server/webhook controlled.
  getSubscriptionPlans: async () => {
    const { data, error } = await supabase.from('subscription_plans').select('*').eq('is_active', true).order('price_bdt');
    if (error) throw handleDbError(error, 'loading subscription plans');
    return data || [];
  },
  getMySubscription: async () => {
    const { data: { session } } = await supabase.auth.getSession();
    const uid = session?.user?.id;
    if (!uid) throw new Error('Please sign in again.');
    const { data, error } = await supabase.from('subscriptions').select('*, subscription_plans(*)')
      .eq('user_id', uid).in('status', ['trialing','active','past_due'])
      .order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (error) throw handleDbError(error, 'loading subscription status');
    return data;
  },
  getMySubscriptionAccess: async () => {
    const { data, error } = await supabase.rpc('get_my_access_status');
    if (error) throw handleDbError(error, 'checking subscription and owner-granted access');
    const status = Array.isArray(data) ? data[0] : data;
    return Boolean(status?.has_access);
  },
  getMyTrialStatus: async () => {
    const { data, error } = await supabase.rpc('get_my_access_status');
    if (error) throw handleDbError(error, 'loading trial and subscription access status');
    const status = Array.isArray(data) ? data[0] : data;
    if (!status) return null;
    return {
      trial_started_at: status.trial_started_at,
      trial_ends_at: status.trial_ends_at,
      is_trial_active: status.access_source === 'free_trial',
      is_trial_expired: !status.has_access && status.access_source === 'expired',
      has_access: Boolean(status.has_access),
      access_source: status.access_source,
      access_until: status.access_until,
      manual_access_starts_at: status.manual_access_starts_at,
      manual_access_until: status.manual_access_until,
      subscription_access_until: status.subscription_access_until
    };
  },
  ownerSearchCustomerByEmail: async (email: string) => {
    const { data, error } = await supabase.rpc('owner_search_customer_by_email', {
      p_email: email.trim().toLowerCase()
    });
    if (error) throw handleDbError(error, 'searching customer by registered email');
    return Array.isArray(data) ? data[0] || null : data || null;
  },
  ownerListCustomers: async (offset = 0) => {
    const { data, error } = await supabase.rpc('owner_list_customers', { p_offset: offset });
    if (error) throw handleDbError(error, 'loading registered customers');
    return data || [];
  },
  ownerSearchCustomer: async (identifier: string) => {
    const { data, error } = await supabase.rpc('owner_search_customer', {
      p_identifier: identifier.trim()
    });
    if (error) throw handleDbError(error, 'searching customer by Gmail or mobile number');
    return Array.isArray(data) ? data[0] || null : data || null;
  },
  ownerSaveCustomerPhone: async (email: string, phone: string) => {
    const { data, error } = await supabase.rpc('owner_save_customer_phone', {
      p_email: email.trim().toLowerCase(),
      p_phone: phone.trim()
    });
    if (error) throw new Error(error.message || 'Could not save the customer mobile number.');
    return Array.isArray(data) ? data[0] || null : data || null;
  },
  ownerGrantCustomerAccess: async (email: string, days: number, payment: {
    note?: string; paymentDate: string; amount: number; method: string; reference?: string;
  }) => {
    const { data, error } = await supabase.rpc('owner_grant_customer_access', {
      p_email: email.trim().toLowerCase(),
      p_days: days,
      p_note: payment.note?.trim() || null,
      p_payment_date: payment.paymentDate,
      p_payment_amount_bdt: payment.amount,
      p_payment_method: payment.method,
      p_payment_reference: payment.reference?.trim() || null
    });
    if (error) throw handleDbError(error, 'granting customer subscription access');
    return Array.isArray(data) ? data[0] || null : data || null;
  },
  ownerGetCustomerAccessHistory: async (userId: string) => {
    const { data, error } = await supabase.rpc('owner_get_customer_access_history', {
      p_user_id: userId
    });
    if (error) throw handleDbError(error, 'loading customer access history');
    return data || [];
  },
  getMyBillingTransactions: async (limit = 100) => {
    const { data: { session } } = await supabase.auth.getSession();
    const uid = session?.user?.id;
    if (!uid) throw new Error('Please sign in again.');
    const { data, error } = await supabase.from('billing_transactions').select('*, subscription_plans(name,billing_interval)')
      .eq('user_id', uid).order('created_at', { ascending: false }).limit(Math.max(1, Math.min(limit, 200)));
    if (error) throw handleDbError(error, 'loading transaction history');
    return data || [];
  },
  getMySubscriptionPaymentHistory: async () => {
    const { data, error } = await supabase.rpc('get_my_subscription_payment_history');
    if (error) throw handleDbError(error, 'loading owner-recorded subscription payments');
    return data || [];
  },
  getMyBillingInvoices: async (limit = 100) => {
    const { data: { session } } = await supabase.auth.getSession();
    const uid = session?.user?.id;
    if (!uid) throw new Error('Please sign in again.');
    const { data, error } = await supabase.from('billing_invoices').select('*')
      .eq('user_id', uid).order('issued_at', { ascending: false }).limit(Math.max(1, Math.min(limit, 200)));
    if (error) throw handleDbError(error, 'loading invoice history');
    return data || [];
  },
  getNagadPaymentSettings: async () => {
    const { data, error } = await supabase.from('billing_payment_settings')
      .select('provider,account_type,receiver_number,instructions,is_active').eq('id',1).maybeSingle();
    if (error) throw handleDbError(error, 'loading Nagad payment settings');
    return data;
  },
  isBillingAdmin: async () => {
    const { data: { session } } = await supabase.auth.getSession();
    const uid = session?.user?.id;
    if (!uid) return false;
    const { data, error } = await supabase.from('billing_admins').select('user_id').eq('user_id',uid).maybeSingle();
    if (error) throw handleDbError(error, 'checking billing permissions');
    return Boolean(data?.user_id);
  },
  getMyNagadPaymentSubmissions: async () => {
    const { data: { session } } = await supabase.auth.getSession();
    const uid = session?.user?.id;
    if (!uid) throw new Error('Please sign in again.');
    const { data, error } = await supabase.from('billing_payment_submissions')
      .select('*, subscription_plans(name,billing_interval)')
      .eq('user_id',uid).order('created_at',{ascending:false}).limit(100);
    if (error) throw handleDbError(error, 'loading your Nagad payment submissions');
    return data || [];
  },
  getPendingNagadPaymentSubmissions: async () => {
    const { data, error } = await supabase.from('billing_payment_submissions')
      .select('*, subscription_plans(name,billing_interval)')
      .eq('status','pending').order('created_at',{ascending:true}).limit(100);
    if (error) throw handleDbError(error, 'loading pending Nagad payment submissions');
    return data || [];
  },
  submitNagadPersonalPayment: async (planId:string,senderNumber:string,transactionId:string) => {
    const { data, error } = await supabase.rpc('submit_nagad_personal_payment',{
      p_plan_id:planId,p_sender_number:senderNumber,p_transaction_id:transactionId
    });
    if (error) throw handleDbError(error, 'submitting Nagad payment');
    return data as string;
  },
  setNagadPersonalReceiver: async (receiverNumber:string) => {
    const { data, error } = await supabase.rpc('set_nagad_personal_receiver',{p_number:receiverNumber});
    if (error) throw handleDbError(error, 'saving Nagad receiver number');
    return data as string;
  },
  reviewNagadPersonalPayment: async (submissionId:string,approve:boolean,note:string='') => {
    const { data, error } = await supabase.rpc('review_nagad_personal_payment',{
      p_submission_id:submissionId,p_approve:approve,p_note:note
    });
    if (error) throw handleDbError(error, 'reviewing Nagad payment');
    return data as string|null;
  },

  // Worker Attendance & Payroll: all operations are scoped to the signed-in account.
  getWorkers: async () => {
    const {data:{session}}=await supabase.auth.getSession(); const uid=session?.user?.id;
    if(!uid) throw new Error('Please sign in again.');
    const {data,error}=await supabase.from('Workers').select('*').eq('user_id',uid).order('full_name');
    if(error) throw handleDbError(error,'loading workers'); return data||[];
  },
  saveWorker: async (worker:{id?:string|null;worker_code:string;full_name:string;phone:string;designation:string;joining_date:string;monthly_salary:number;attendance_bonus:number;attendance_applicable:boolean;monthly_working_days:number;is_active:boolean}) => {
    const {data:{session}}=await supabase.auth.getSession(); const uid=session?.user?.id;
    if(!uid) throw new Error('Please sign in again.');

    // Never send an absent/null id on INSERT. The Workers.id column is UUID
    // with a database-generated default; including id:null bypasses that default.
    const {id, ...workerFields} = worker;
    const payload={...workerFields,user_id:uid,updated_at:new Date().toISOString()};
    const q=id
      ? supabase.from('Workers').update(payload).eq('id',id).eq('user_id',uid)
      : supabase.from('Workers').insert([{...payload,created_at:new Date().toISOString()}]);

    const {data,error}=await q.select();
    if(error) throw handleDbError(error,'saving worker');
    if(!data?.length) throw new Error('Worker was not saved. Check account permissions.');
    return data[0];
  },
  setWorkerActive: async (id:string,is_active:boolean) => {
    const {data:{session}}=await supabase.auth.getSession(); const uid=session?.user?.id;
    if(!uid) throw new Error('Please sign in again.');
    const {data,error}=await supabase.from('Workers').update({is_active,updated_at:new Date().toISOString()}).eq('id',id).eq('user_id',uid).select();
    if(error) throw handleDbError(error,'updating worker'); if(!data?.length) throw new Error('Worker not found.'); return data[0];
  },
  getWorkerAttendance: async (date:string) => {
    const {data:{session}}=await supabase.auth.getSession(); const uid=session?.user?.id;
    if(!uid) throw new Error('Please sign in again.');
    const {data,error}=await supabase.from('WorkerAttendance').select('*').eq('user_id',uid).eq('attendance_date',date);
    if(error) throw handleDbError(error,'loading attendance'); return data||[];
  },
  getWorkerAttendanceForMonth: async (month:string) => {
    const {data:{session}}=await supabase.auth.getSession(); const uid=session?.user?.id;
    if(!uid) throw new Error('Please sign in again.');
    const [year,monthNumber]=month.split('-').map(Number);
    const lastDay=new Date(year,monthNumber,0).getDate();
    const start=month+'-01', end=month+'-'+String(lastDay).padStart(2,'0');
    const {data,error}=await supabase.from('WorkerAttendance').select('*').eq('user_id',uid).gte('attendance_date',start).lte('attendance_date',end);
    if(error) throw handleDbError(error,'loading monthly attendance'); return data||[];
  },
  saveWorkerAttendance: async (rows:Array<{worker_id:string;attendance_date:string;status:string;check_in?:string|null;check_out?:string|null;note?:string}>) => {
    const {data:{session}}=await supabase.auth.getSession(); const uid=session?.user?.id;
    if(!uid) throw new Error('Please sign in again.');
    const payload=rows.map(r=>({...r,user_id:uid,updated_at:new Date().toISOString()}));
    const {data,error}=await supabase.from('WorkerAttendance').upsert(payload,{onConflict:'user_id,worker_id,attendance_date'}).select();
    if(error) throw handleDbError(error,'saving attendance'); return data||[];
  },
  getWorkerNightAttendance: async (date:string) => {
    const { data: { session } } = await supabase.auth.getSession();
    const uid = session?.user?.id;
    if (!uid) throw new Error('Please sign in again.');
    const { data, error } = await supabase.from('WorkerNightAttendance')
      .select('*').eq('user_id', uid).eq('attendance_date', date);
    if (error) throw handleDbError(error, 'loading night attendance');
    return data || [];
  },
  saveWorkerNightAttendance: async (rows:Array<{worker_id:string;attendance_date:string;status:string;check_in?:string|null;check_out?:string|null;note?:string}>) => {
    const { data: { session } } = await supabase.auth.getSession();
    const uid = session?.user?.id;
    if (!uid) throw new Error('Please sign in again.');
    const updated_at = new Date().toISOString();
    const payload = rows.map(row => ({...row, user_id:uid, updated_at}));
    const { data, error } = await supabase.from('WorkerNightAttendance')
      .upsert(payload, {onConflict:'user_id,worker_id,attendance_date'}).select();
    if (error) throw handleDbError(error, 'saving night attendance');
    return data || [];
  },
  claimAttendanceReminder: async (date:string, attendanceSession:'morning'|'night') => {
    const {data:{session}} = await supabase.auth.getSession();
    if (!session?.user?.id) throw new Error('Please sign in again.');
    const {data,error} = await supabase.rpc('claim_worker_attendance_reminder',{
      p_attendance_date:date,
      p_session:attendanceSession,
    });
    if (error) throw handleDbError(error,'claiming attendance reminder');
    return data === true;
  },
  completeAttendanceReminder: async (date:string, attendanceSession:'morning'|'night') => {
    const {data:{session}} = await supabase.auth.getSession();
    if (!session?.user?.id) throw new Error('Please sign in again.');
    const {data,error} = await supabase.rpc('complete_worker_attendance_reminder',{
      p_attendance_date:date,
      p_session:attendanceSession,
    });
    if (error) throw handleDbError(error,'completing attendance reminder');
    return data === true;
  },
  releaseAttendanceReminder: async (date:string, attendanceSession:'morning'|'night') => {
    const {data:{session}} = await supabase.auth.getSession();
    const uid = session?.user?.id;
    if (!uid) return;
    const {error} = await supabase.from('WorkerReminderDeliveries')
      .delete().eq('user_id',uid).eq('attendance_date',date)
      .eq('session',attendanceSession).eq('status','pending');
    if(error) console.warn('Unable to release failed notification claim:',error.message);
  },
  getWorkerPayroll: async (month:string) => {
    const {data:{session}}=await supabase.auth.getSession(); const uid=session?.user?.id;
    if(!uid) throw new Error('Please sign in again.');
    const {data,error}=await supabase.from('WorkerPayroll').select('*').eq('user_id',uid).eq('month_key',month);
    if(error) throw handleDbError(error,'loading payroll'); return data||[];
  },
  saveWorkerPayroll: async (p:{worker_id:string;month_key:string;basic_salary:number;overtime_hours:number;overtime_amount:number;attendance_bonus:number;bonus:number;deduction:number;advance_deduction:number;net_salary:number;status:'draft'|'paid';paid_at:string|null}) => {
    const {data:{session}}=await supabase.auth.getSession(); const uid=session?.user?.id;
    if(!uid) throw new Error('Please sign in again.');
    const {data,error}=await supabase.from('WorkerPayroll').upsert({...p,user_id:uid,updated_at:new Date().toISOString()},{onConflict:'user_id,worker_id,month_key'}).select();
    if(error) throw handleDbError(error,'saving payroll'); return data?.[0];
  },

  getWorkerSmsEnabled: async (): Promise<boolean> => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) throw new Error('Please sign in again.');
    const [{ data: globalEnabled, error: globalError }, { data: ownSetting, error: ownError }] = await Promise.all([
      supabase.rpc('get_worker_sms_enabled'),
      supabase.from('customer_service_settings').select('worker_sms_enabled').maybeSingle()
    ]);
    if (globalError) throw handleDbError(globalError, 'checking global SMS service status');
    if (ownError) throw handleDbError(ownError, 'checking your SMS permission');
    return globalEnabled === true && ownSetting?.worker_sms_enabled === true;
  },
  ownerGetCustomerWorkerSms: async (customerId: string): Promise<boolean> => {
    const { data, error } = await supabase.rpc('owner_get_customer_worker_sms', { p_customer_id: customerId });
    if (error) throw handleDbError(error, 'checking customer SMS permission');
    return data === true;
  },
  ownerSetCustomerWorkerSms: async (customerId: string, enabled: boolean): Promise<boolean> => {
    const { data, error } = await supabase.rpc('owner_set_customer_worker_sms', { p_customer_id: customerId, p_enabled: enabled });
    if (error) throw handleDbError(error, 'updating customer SMS permission');
    return data === true;
  },
  setWorkerSmsEnabled: async (enabled: boolean): Promise<boolean> => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) throw new Error('Please sign in again.');
    const { data, error } = await supabase.rpc('owner_set_worker_sms_enabled', { p_enabled: enabled });
    if (error) throw handleDbError(error, 'updating SMS service status');
    return data === true;
  },

  // Worker documents are stored in a private account-scoped bucket.
  // Send SMS through the authenticated DNotify Edge Function. API tokens never enter the browser.
  sendWorkerSms: async (payload: {
    worker_id: string;
    event_type: 'salary_paid' | 'advance_paid' | 'custom' | 'worker_completed';
    related_id?: string;
    idempotency_key?: string;
    message: string;
  }) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) throw new Error('Please sign in again.');
    const { data, error } = await supabase.functions.invoke('send-worker-sms', {
      body: payload,
      headers: { Authorization: 'Bearer ' + session.access_token }
    });
    if (error) throw new Error(error.message || 'DNotify SMS request failed.');
    if (!data?.ok && !data?.duplicate) throw new Error(data?.error || 'DNotify did not accept the SMS.');
    return data;
  },

  getWorkerSmsLogs: async (limit = 100) => {
    const { data: { session } } = await supabase.auth.getSession();
    const uid = session?.user?.id;
    if (!uid) throw new Error('Please sign in again.');
    const { data, error } = await supabase
      .from('WorkerSmsLogs')
      .select('id, worker_id, event_type, related_id, idempotency_key, mobile, message, sms_mode, sender_id, status, error_message, attempts, created_at, accepted_at')
      .eq('user_id', uid)
      .order('created_at', { ascending: false })
      .limit(Math.max(1, Math.min(limit, 200)));
    if (error) throw handleDbError(error, 'loading SMS history');
    return data || [];
  },

  getWorkerDocuments: async (workerId: string) => {
    const { data: { session } } = await supabase.auth.getSession();
    const uid = session?.user?.id;
    if (!uid) throw new Error('Please sign in again.');
    const { data, error } = await supabase
      .from('WorkerDocuments')
      .select('*')
      .eq('user_id', uid)
      .eq('worker_id', workerId)
      .order('uploaded_at', { ascending: false });
    if (error) throw handleDbError(error, 'loading worker documents');
    return data || [];
  },

  uploadWorkerDocument: async (
    workerId: string,
    documentType: 'profile_photo' | 'nid_front' | 'nid_back' | 'birth_certificate' | 'driving_license' | 'passport' | 'other',
    file: File
  ) => {
    const { data: { session } } = await supabase.auth.getSession();
    const uid = session?.user?.id;
    if (!uid) throw new Error('Please sign in again.');
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowed.includes(file.type)) throw new Error('Use JPG, PNG, WEBP or PDF files only.');
    if (file.size <= 0 || file.size > 10 * 1024 * 1024) throw new Error('File size must be 10 MB or less.');

    const { data: workerRow, error: workerCheckError } = await supabase
      .from('Workers')
      .select('id')
      .eq('id', workerId)
      .eq('user_id', uid)
      .maybeSingle();
    if (workerCheckError) throw handleDbError(workerCheckError, 'checking worker document ownership');
    if (!workerRow) throw new Error('Worker not found in this account.');

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100) || 'document';
    const uniquePart = typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : String(Date.now()) + '-' + Math.random().toString(36).slice(2, 9);
    const filePath = uid + '/' + workerId + '/' + documentType + '/' + uniquePart + '-' + safeName;

    const { error: uploadError } = await supabase.storage
      .from('worker-documents')
      .upload(filePath, file, { contentType: file.type, upsert: false });
    if (uploadError) throw handleDbError(uploadError, 'uploading worker document');

    const { data, error } = await supabase
      .from('WorkerDocuments')
      .insert([{
        user_id: uid,
        worker_id: workerId,
        document_type: documentType,
        file_path: filePath,
        file_name: file.name,
        mime_type: file.type,
        file_size: file.size
      }])
      .select()
      .single();

    if (error) {
      // Keep the uploaded object rather than risking deletion of a document.
      throw handleDbError(error, 'saving worker document details');
    }
    return data;
  },

  getWorkerDocumentSignedUrl: async (filePath: string) => {
    const { data: { session } } = await supabase.auth.getSession();
    const uid = session?.user?.id;
    if (!uid) throw new Error('Please sign in again.');
    if (!filePath.startsWith(uid + '/')) throw new Error('This document does not belong to the current account.');
    const { data, error } = await supabase.storage
      .from('worker-documents')
      .createSignedUrl(filePath, 60 * 60);
    if (error) throw handleDbError(error, 'opening worker document');
    return data.signedUrl;
  },

  getWorkerSalaryIncrements: async (workerId?: string) => {
    const { data: { session } } = await supabase.auth.getSession();
    const uid = session?.user?.id;
    if (!uid) throw new Error('Please sign in again.');
    let query = supabase.from('WorkerSalaryIncrements').select('*').eq('user_id', uid);
    if (workerId) query = query.eq('worker_id', workerId);
    const { data, error } = await query.order('effective_date', { ascending: false });
    if (error) throw handleDbError(error, 'loading salary increment history');
    return data || [];
  },

  addWorkerSalaryIncrement: async (increment: {
    worker_id: string;
    previous_salary: number;
    increment_amount: number;
    increment_percentage: number;
    new_salary: number;
    effective_date: string;
    reason: string;
    notes?: string;
    approved_by?: string;
  }) => {
    const { data: { session } } = await supabase.auth.getSession();
    const uid = session?.user?.id;
    if (!uid) throw new Error('Please sign in again.');
    const { data, error } = await supabase
      .from('WorkerSalaryIncrements')
      .insert([{ ...increment, user_id: uid }])
      .select()
      .single();
    if (error) throw handleDbError(error, 'saving salary increment');
    return data;
  },

  getWorkerAdvances: async (workerId?: string) => {
    const { data: { session } } = await supabase.auth.getSession();
    const uid = session?.user?.id;
    if (!uid) throw new Error('Please sign in again.');
    let query = supabase.from('WorkerAdvances').select('*').eq('user_id', uid);
    if (workerId) query = query.eq('worker_id', workerId);
    const { data, error } = await query.order('request_date', { ascending: false });
    if (error) throw handleDbError(error, 'loading worker advances');
    return data || [];
  },

  addWorkerAdvance: async (advance: {
    worker_id: string;
    amount: number;
    request_date: string;
    deduct_from_month: string;
    reason: string;
  }) => {
    const { data: { session } } = await supabase.auth.getSession();
    const uid = session?.user?.id;
    if (!uid) throw new Error('Please sign in again.');
    const { data, error } = await supabase
      .from('WorkerAdvances')
      .insert([{
        ...advance,
        reason: advance.reason?.trim() || 'Salary advance',
        user_id: uid,
        outstanding_amount: advance.amount,
        status: 'outstanding',
        updated_at: new Date().toISOString()
      }])
      .select()
      .single();
    if (error) throw handleDbError(error, 'recording worker advance');
    return data;
  },

  getWorkerPayrollForYear: async (year: number) => {
    const { data: { session } } = await supabase.auth.getSession();
    const uid = session?.user?.id;
    if (!uid) throw new Error('Please sign in again.');
    const start = year + '-01-01T00:00:00+06:00';
    const end = (year + 1) + '-01-01T00:00:00+06:00';
    const { data, error } = await supabase
      .from('WorkerPayroll')
      .select('*')
      .eq('user_id', uid)
      .eq('status', 'paid')
      .gte('paid_at', start)
      .lt('paid_at', end)
      .order('paid_at', { ascending: true });
    if (error) throw handleDbError(error, 'loading annual salary report');
    return data || [];
  },

  getWorkerAdvancesForYear: async (year: number) => {
    const { data: { session } } = await supabase.auth.getSession();
    const uid = session?.user?.id;
    if (!uid) throw new Error('Please sign in again.');
    const start = year + '-01-01';
    const end = (year + 1) + '-01-01';
    const { data, error } = await supabase
      .from('WorkerAdvances')
      .select('*')
      .eq('user_id', uid)
      .gte('request_date', start)
      .lt('request_date', end)
      .order('request_date', { ascending: true });
    if (error) throw handleDbError(error, 'loading annual advance report');
    return data || [];
  },

  getAppLockStatus: async (): Promise<{ enabled: boolean; updatedAt: string | null }> => {
    const data = await invokeAppLock({ action: 'status' });
    return { enabled: Boolean(data.enabled), updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : null };
  },

  setAppLock: async (password: string): Promise<{ updatedAt: string }> => {
    const data = await invokeAppLock({ action: 'set', newPassword: password });
    if (typeof data.updatedAt !== 'string') throw new Error('App Lock version could not be confirmed.');
    return { updatedAt: data.updatedAt };
  },

  verifyAppLock: async (password: string): Promise<{ updatedAt: string }> => {
    const data = await invokeAppLock({ action: 'verify', password });
    if (typeof data.updatedAt !== 'string') throw new Error('App Lock verification response was incomplete.');
    return { updatedAt: data.updatedAt };
  },

  changeAppLock: async (currentPassword: string, newPassword: string): Promise<{ updatedAt: string }> => {
    const data = await invokeAppLock({ action: 'change', currentPassword, newPassword });
    if (typeof data.updatedAt !== 'string') throw new Error('App Lock password version could not be confirmed.');
    return { updatedAt: data.updatedAt };
  },

  requestAppLockReset: async (email: string): Promise<{ success: boolean; message?: string }> => {
    if (!isConfigured()) return { success: false, message: 'Supabase configuration is missing.' };
    const cleanEmail = email.trim().toLowerCase();
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail);
    if (error) {
      console.error('App Lock recovery email request failed:', error);
      return { success: false, message: 'Gmail-এ ৮ সংখ্যার OTP পাঠানো যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।' };
    }
    return { success: true, message: 'An 8-digit OTP has been sent to your Gmail.' };
  },

  resetAppLockWithOtp: async (email: string, otp: string, newPassword: string): Promise<{ updatedAt: string }> => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanOtp = otp.replace(/\D/g, '');
    if (!/^\d{8}$/.test(cleanOtp)) throw new Error('Enter the exact 8-digit Gmail OTP.');
    const data = await invokeAppLock({ action: 'reset', email: cleanEmail, otp: cleanOtp, newPassword });
    if (typeof data.updatedAt !== 'string') throw new Error('App Lock reset response was incomplete.');
    return { updatedAt: data.updatedAt };
  },

  resetPassword: async (email: string) => {
    if (!isConfigured()) return { success: false, message: 'Supabase configuration is missing.' };
    const cleanEmail = email.trim().toLowerCase();
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail);
    if (error) {
      console.error('Password recovery email request failed:', error);
      return { success: false, message: 'ইমেইলে ৮ সংখ্যার যাচাইকরণ কোড পাঠানো যায়নি। ইমেইল ঠিকানা যাচাই করে আবার চেষ্টা করুন।' };
    }
    return { success: true, message: 'এই Gmail-এ অ্যাকাউন্ট থাকলে ৮ সংখ্যার রিসেট কোড পাঠানো হবে।' };
  },

  verifyResetCode: async (email: string, token: string) => {
    if (!isConfigured()) return { success: false, message: 'Supabase configuration is missing.' };
    const cleanEmail = email.trim().toLowerCase();
    const cleanToken = token.replace(/\D/g, '');
    if (!/^\d{8}$/.test(cleanToken)) {
      return { success: false, message: 'ইমেইলে পাওয়া সঠিক ৮ সংখ্যার কোডটি লিখুন।' };
    }
    const { error } = await supabase.auth.verifyOtp({
      email: cleanEmail,
      token: cleanToken,
      type: 'recovery'
    });
    if (error) {
      console.error('Password recovery code verification failed:', error);
      return { success: false, message: 'কোডটি ভুল অথবা মেয়াদ শেষ হয়েছে। নতুন কোড নিন।' };
    }
    return { success: true, message: 'কোড যাচাই সফল হয়েছে।' };
  },

  updatePassword: async (newPass: string) => {
    if (!isConfigured()) return { success: false, message: 'Supabase configuration is missing.' };
    if (newPass.length < 8) return { success: false, message: 'নতুন পাসওয়ার্ড অন্তত ৮ অক্ষরের হতে হবে।' };
    const { error } = await supabase.auth.updateUser({ password: newPass });
    if (error) {
      console.error('Password update failed:', error);
      return { success: false, message: 'নতুন পাসওয়ার্ড সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।' };
    }
    return { success: true, message: 'পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে।' };
  }
};
