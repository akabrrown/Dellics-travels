"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { DELLICS_SHARED } from "@dellics/config";
import { adminApi } from "@/lib/api";

const SERVICE_OPTIONS = [
  "Flight reservations",
  "Hotels / accommodation",
  "Tours & holiday packages",
  "Visa assistance",
  "Airport transfers / car hire",
  "Travel insurance",
  "eSIM / connectivity",
  "Diaspora / Ghana tours",
  "Travel consultation",
  "Corporate / group travel",
  "Other service",
];

function getVerifiedPaymentText(): string {
  const pd: any = (DELLICS_SHARED as any).paymentDetails || {};
  const parts: string[] = [];
  if (pd.bankName || pd.accountNumber) {
    parts.push(
      [
        pd.bankName ? `Bank: ${pd.bankName}` : "",
        pd.bankBranch ? `Branch: ${pd.bankBranch}` : "",
        pd.accountName ? `Name: ${pd.accountName}` : "",
        pd.accountNumber ? `Acct: ${pd.accountNumber}` : "",
      ]
        .filter(Boolean)
        .join(" | "),
    );
  }
  if (pd.momoNetwork || pd.momoNumber) {
    parts.push(
      [pd.momoNetwork ? `MoMo: ${pd.momoNetwork}` : "", pd.momoNumber ? `No: ${pd.momoNumber}` : ""]
        .filter(Boolean)
        .join(" | "),
    );
  }
  return parts.length > 0 ? parts.join(" — ") : "Payment details: contact Dellics Travels";
}

export function EnquiryStepWizardModal({
  open,
  editingLead,
  customers,
  staffOptions,
  onClose,
  onSaved,
  notify,
}: {
  open: boolean;
  editingLead: any | null;
  customers: any[];
  staffOptions: Array<{ id: string; name: string; email: string }>;
  onClose: () => void;
  onSaved: () => void;
  notify: (t: "success" | "error", m: string) => void;
}) {
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);

  // Step 1
  const [customerId, setCustomerId] = useState("");
  const [fullName, setFullName] = useState("");
  const [company, setCompany] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [countryCity, setCountryCity] = useState("");
  const [preferredContact, setPreferredContact] = useState("WhatsApp");
  const [services, setServices] = useState<string[]>(["Flight reservations"]);
  const [departure, setDeparture] = useState("");
  const [destination, setDestination] = useState("");
  const [departureDate, setDepartureDate] = useState("");
  const [returnDate, setReturnDate] = useState("");
  const [datesFlexible, setDatesFlexible] = useState("No");
  const [adults, setAdults] = useState("1");
  const [children, setChildren] = useState("0");
  const [infants, setInfants] = useState("0");
  const [childAges, setChildAges] = useState("");
  const [purpose, setPurpose] = useState("Leisure");
  const [budget, setBudget] = useState("");
  const [currency, setCurrency] = useState("GHS");
  const [specialRequests, setSpecialRequests] = useState("");

  // Step 2
  const [flightType, setFlightType] = useState("Return");
  const [cabinClass, setCabinClass] = useState("Economy");
  const [preferredAirline, setPreferredAirline] = useState("");
  const [baggage, setBaggage] = useState("");
  const [hotelCategory, setHotelCategory] = useState("");
  const [roomType, setRoomType] = useState("");
  const [mealPlan, setMealPlan] = useState("");
  const [hotelCheckIn, setHotelCheckIn] = useState("");
  const [hotelCheckOut, setHotelCheckOut] = useState("");
  const [preferredHotel, setPreferredHotel] = useState("");
  const [tourType, setTourType] = useState("");
  const [tourActivities, setTourActivities] = useState("");
  const [visaType, setVisaType] = useState("");
  const [passportNationality, setPassportNationality] = useState("");
  const [visaStage, setVisaStage] = useState("");
  const [transferNeeds, setTransferNeeds] = useState("");
  const [insuranceNeeds, setInsuranceNeeds] = useState("");
  const [esimNeeds, setEsimNeeds] = useState("");
  const [otherNeeds, setOtherNeeds] = useState("");

  // Step 3
  const [source, setSource] = useState("WHATSAPP");
  const [assignedAgent, setAssignedAgent] = useState("");
  const [priority, setPriority] = useState("normal");
  const [budgetConfirmed, setBudgetConfirmed] = useState("Pending");
  const [decisionTimeline, setDecisionTimeline] = useState("");
  const [missingInfo, setMissingInfo] = useState("");
  const [nextAction, setNextAction] = useState("");
  const [nextFollowup, setNextFollowup] = useState("");
  const [followupChannel, setFollowupChannel] = useState("WhatsApp");

  useEffect(() => {
    if (!open) return;
    setStep(1);
    const w = editingLead?.wizard_data && typeof editingLead.wizard_data === "object" ? editingLead.wizard_data : {};
    const s1 = w.step1 || {};
    const s2 = w.step2 || {};
    const s3 = w.step3 || {};

    setCustomerId(editingLead?.user_id || "");
    setFullName(s1.fullName || editingLead?.contact_name || editingLead?.user?.name || "");
    setCompany(s1.company || "");
    setPhone(s1.phone || editingLead?.contact_phone || editingLead?.user?.phone || "");
    setEmail(s1.email || editingLead?.contact_email || editingLead?.user?.email || "");
    setCountryCity(s1.countryCity || "");
    setPreferredContact(s1.preferredContact || "WhatsApp");
    setServices(Array.isArray(s1.services) && s1.services.length > 0 ? s1.services : [editingLead?.interest || "Flight reservations"]);
    setDeparture(s1.departure || "");
    setDestination(s1.destination || editingLead?.destination || "");
    setDepartureDate(s1.departureDate || editingLead?.travel_dates || "");
    setReturnDate(s1.returnDate || "");
    setDatesFlexible(s1.datesFlexible || "No");
    setAdults(String(s1.adults ?? editingLead?.people_count ?? 1));
    setChildren(String(s1.children ?? 0));
    setInfants(String(s1.infants ?? 0));
    setChildAges(s1.childAges || "");
    setPurpose(s1.purpose || "Leisure");
    setBudget(s1.budget || (editingLead?.estimated_value ? String(editingLead.estimated_value) : ""));
    setCurrency(editingLead?.currency || "GHS");
    setSpecialRequests(s1.specialRequests || editingLead?.notes || "");

    setFlightType(s2.flightType || "Return");
    setCabinClass(s2.cabinClass || "Economy");
    setPreferredAirline(s2.preferredAirline || "");
    setBaggage(s2.baggage || "");
    setHotelCategory(s2.hotelCategory || "");
    setRoomType(s2.roomType || "");
    setMealPlan(s2.mealPlan || "");
    setHotelCheckIn(s2.hotelCheckIn || "");
    setHotelCheckOut(s2.hotelCheckOut || "");
    setPreferredHotel(s2.preferredHotel || "");
    setTourType(s2.tourType || "");
    setTourActivities(s2.tourActivities || "");
    setVisaType(s2.visaType || "");
    setPassportNationality(s2.passportNationality || "");
    setVisaStage(s2.visaStage || "");
    setTransferNeeds(s2.transferNeeds || "");
    setInsuranceNeeds(s2.insuranceNeeds || "");
    setEsimNeeds(s2.esimNeeds || "");
    setOtherNeeds(s2.otherNeeds || "");

    setSource(editingLead?.source || "WHATSAPP");
    setAssignedAgent(editingLead?.assigned_agent || "");
    setPriority(s3.priority || "normal");
    setBudgetConfirmed(s3.budgetConfirmed || "Pending");
    setDecisionTimeline(s3.decisionTimeline || "");
    setMissingInfo(s3.missingInfo || "");
    setNextAction(s3.nextAction || "");
    setNextFollowup(editingLead?.next_followup ? String(editingLead.next_followup).slice(0, 16) : "");
    setFollowupChannel(s3.followupChannel || "WhatsApp");
  }, [open, editingLead]);

  if (!open) return null;

  const hasSrv = (kw: string) => services.some((s) => s.toLowerCase().includes(kw.toLowerCase()));
  const toggleService = (srv: string) =>
    setServices((prev) => (prev.includes(srv) ? prev.filter((x) => x !== srv) : [...prev, srv]));

  const submitWizard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      notify("error", "Full name is required.");
      setStep(1);
      return;
    }
    setSaving(true);
    try {
      const totalPax = Math.max(1, (Number(adults) || 0) + (Number(children) || 0) + (Number(infants) || 0));
      const estVal = Number(String(budget).replace(/[^0-9.]/g, "")) || undefined;
      const payload = {
        userId: customerId || undefined,
        contactName: fullName.trim(),
        contactEmail: email.trim() || undefined,
        contactPhone: phone.trim() || undefined,
        interest: services[0] || "flight",
        destination: destination.trim() || undefined,
        travelDates: [departureDate, returnDate].filter(Boolean).join(" – ") || undefined,
        peopleCount: totalPax,
        estimatedValue: estVal,
        currency,
        source,
        assignedAgent: assignedAgent || undefined,
        nextFollowup: nextFollowup || undefined,
        notes: specialRequests.trim() || undefined,
        wizardData: {
          step1: {
            fullName, company, phone, email, countryCity, preferredContact, services,
            departure, destination, departureDate, returnDate, datesFlexible,
            adults: Number(adults) || 1, children: Number(children) || 0, infants: Number(infants) || 0,
            childAges, purpose, budget, specialRequests,
          },
          step2: {
            flightType, cabinClass, preferredAirline, baggage,
            hotelCategory, roomType, mealPlan, hotelCheckIn, hotelCheckOut, preferredHotel,
            tourType, tourActivities, visaType, passportNationality, visaStage,
            transferNeeds, insuranceNeeds, esimNeeds, otherNeeds,
          },
          step3: {
            priority, budgetConfirmed, decisionTimeline, missingInfo, nextAction, followupChannel,
          },
        },
      };
      if (editingLead) {
        await adminApi.patch(`/crm/enquiries/${editingLead.id}/wizard`, payload);
        notify("success", "Enquiry wizard updated.");
      } else {
        await adminApi.post("/crm/enquiries", payload);
        notify("success", "Customer enquiry created.");
      }
      onClose();
      onSaved();
    } catch (err: any) {
      notify("error", err?.message || "Failed to save enquiry.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-3 sm:p-4">
      <form onSubmit={submitWizard} className="bg-white rounded-3xl max-w-3xl w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 space-y-4 text-xs">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-bold text-base text-[#0A0060]">
              {editingLead ? "Edit Customer Enquiry" : "Customer Enquiry Wizard"}
            </h3>
            <p className="text-[11px] text-slate-500">Do not enter passport numbers, payment card details or bank information.</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100"><X className="size-4" /></button>
        </div>

        {/* Step Tabs */}
        <div className="grid grid-cols-3 gap-2">
          {[
            { n: 1, label: "01 Customer & Trip" },
            { n: 2, label: "02 Service Details" },
            { n: 3, label: "03 Internal Use" },
          ].map((s) => (
            <button
              key={s.n}
              type="button"
              onClick={() => setStep(s.n)}
              className={`py-2 px-3 rounded-xl font-bold text-[11px] border cursor-pointer ${
                step === s.n ? "bg-[#0A0060] text-white border-[#0A0060]" : "bg-slate-50 text-slate-600 border-slate-200"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        {step === 1 && (
          <div className="space-y-4">
            {customers.length > 0 && (
              <div>
                <label className="font-bold text-slate-600 block mb-1">Link Existing Customer (Optional)</label>
                <select
                  value={customerId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setCustomerId(id);
                    const c = customers.find((x) => x.id === id);
                    if (c) {
                      setFullName(c.name || "");
                      setEmail(c.email || "");
                      setPhone(c.phone || "");
                    }
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
                >
                  <option value="">-- New or unlinked customer --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.name || c.email} ({c.email})</option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><label className="font-bold text-slate-600 block mb-1">Full name *</label><input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
              <div><label className="font-bold text-slate-600 block mb-1">Company / organisation</label><input value={company} onChange={(e) => setCompany(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
              <div><label className="font-bold text-slate-600 block mb-1">Phone / WhatsApp *</label><input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
              <div><label className="font-bold text-slate-600 block mb-1">Email address</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
              <div><label className="font-bold text-slate-600 block mb-1">Country of residence / city</label><input value={countryCity} onChange={(e) => setCountryCity(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
              <div>
                <label className="font-bold text-slate-600 block mb-1">Preferred contact method</label>
                <select value={preferredContact} onChange={(e) => setPreferredContact(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
                  <option value="WhatsApp">WhatsApp</option>
                  <option value="Phone">Phone</option>
                  <option value="Email">Email</option>
                </select>
              </div>
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1.5">What can we help you with? (tick all that apply)</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {SERVICE_OPTIONS.map((srv) => (
                  <label key={srv} className="inline-flex items-center gap-2 p-2 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                    <input type="checkbox" checked={services.includes(srv)} onChange={() => toggleService(srv)} />
                    <span className="text-[11px] font-medium">{srv}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><label className="font-bold text-slate-600 block mb-1">Departure city / country</label><input value={departure} onChange={(e) => setDeparture(e.target.value)} placeholder="e.g. Accra, Ghana" className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
              <div><label className="font-bold text-slate-600 block mb-1">Destination(s)</label><input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="e.g. London, UK" className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
              <div><label className="font-bold text-slate-600 block mb-1">Departure date</label><input type="date" value={departureDate} onChange={(e) => setDepartureDate(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
              <div><label className="font-bold text-slate-600 block mb-1">Return date</label><input type="date" value={returnDate} onChange={(e) => setReturnDate(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
              <div>
                <label className="font-bold text-slate-600 block mb-1">Dates flexible?</label>
                <select value={datesFlexible} onChange={(e) => setDatesFlexible(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
                  <option value="No">No</option>
                  <option value="Yes">Yes</option>
                </select>
              </div>
              <div className="grid grid-cols-4 gap-2">
                <div><label className="font-bold text-slate-600 block mb-1">Adults</label><input type="number" min="0" value={adults} onChange={(e) => setAdults(e.target.value)} className="w-full px-2 py-2 border border-slate-200 rounded-xl" /></div>
                <div><label className="font-bold text-slate-600 block mb-1">Child</label><input type="number" min="0" value={children} onChange={(e) => setChildren(e.target.value)} className="w-full px-2 py-2 border border-slate-200 rounded-xl" /></div>
                <div><label className="font-bold text-slate-600 block mb-1">Infants</label><input type="number" min="0" value={infants} onChange={(e) => setInfants(e.target.value)} className="w-full px-2 py-2 border border-slate-200 rounded-xl" /></div>
                <div><label className="font-bold text-slate-600 block mb-1">Ages</label><input value={childAges} onChange={(e) => setChildAges(e.target.value)} placeholder="e.g. 5,8" className="w-full px-2 py-2 border border-slate-200 rounded-xl" /></div>
              </div>
              <div><label className="font-bold text-slate-600 block mb-1">Travel purpose</label><input value={purpose} onChange={(e) => setPurpose(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-1"><label className="font-bold text-slate-600 block mb-1">Currency</label><select value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full px-2 py-2 border border-slate-200 rounded-xl bg-white"><option>GHS</option><option>USD</option><option>GBP</option><option>EUR</option></select></div>
                <div className="col-span-2"><label className="font-bold text-slate-600 block mb-1">Estimated budget</label><input value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="e.g. 15000" className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
              </div>
            </div>
            <div><label className="font-bold text-slate-600 block mb-1">Special requests / accessibility / notes</label><textarea rows={2} value={specialRequests} onChange={(e) => setSpecialRequests(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            {hasSrv("flight") && (
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="font-bold text-[#0A0060]">Flight Details</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div><label className="text-[11px] font-bold text-slate-600 block mb-1">Flight type</label><select value={flightType} onChange={(e) => setFlightType(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"><option>Return</option><option>One-way</option><option>Multi-city</option></select></div>
                  <div><label className="text-[11px] font-bold text-slate-600 block mb-1">Cabin class</label><select value={cabinClass} onChange={(e) => setCabinClass(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"><option>Economy</option><option>Premium Economy</option><option>Business</option><option>First</option></select></div>
                  <div><label className="text-[11px] font-bold text-slate-600 block mb-1">Preferred airline / route</label><input value={preferredAirline} onChange={(e) => setPreferredAirline(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white" /></div>
                  <div><label className="text-[11px] font-bold text-slate-600 block mb-1">Baggage requirements</label><input value={baggage} onChange={(e) => setBaggage(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white" /></div>
                </div>
              </div>
            )}
            {hasSrv("hotel") && (
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="font-bold text-[#0A0060]">Hotel / Accommodation</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div><label className="text-[11px] font-bold text-slate-600 block mb-1">Category</label><input value={hotelCategory} onChange={(e) => setHotelCategory(e.target.value)} placeholder="3 / 4 / 5 star" className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white" /></div>
                  <div><label className="text-[11px] font-bold text-slate-600 block mb-1">Room type / count</label><input value={roomType} onChange={(e) => setRoomType(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white" /></div>
                  <div><label className="text-[11px] font-bold text-slate-600 block mb-1">Meal plan</label><input value={mealPlan} onChange={(e) => setMealPlan(e.target.value)} placeholder="B&B / Half board" className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white" /></div>
                  <div><label className="text-[11px] font-bold text-slate-600 block mb-1">Check-in</label><input type="date" value={hotelCheckIn} onChange={(e) => setHotelCheckIn(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white" /></div>
                  <div><label className="text-[11px] font-bold text-slate-600 block mb-1">Check-out</label><input type="date" value={hotelCheckOut} onChange={(e) => setHotelCheckOut(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white" /></div>
                  <div><label className="text-[11px] font-bold text-slate-600 block mb-1">Preferred area/hotel</label><input value={preferredHotel} onChange={(e) => setPreferredHotel(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white" /></div>
                </div>
              </div>
            )}
            {(hasSrv("tour") || hasSrv("diaspora") || hasSrv("corporate")) && (
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="font-bold text-[#0A0060]">Tours &amp; Holiday Packages</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div><label className="text-[11px] font-bold text-slate-600 block mb-1">Tour type</label><input value={tourType} onChange={(e) => setTourType(e.target.value)} placeholder="Private / Group / Family" className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white" /></div>
                  <div><label className="text-[11px] font-bold text-slate-600 block mb-1">Duration / preferred activities</label><input value={tourActivities} onChange={(e) => setTourActivities(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white" /></div>
                </div>
              </div>
            )}
            {hasSrv("visa") && (
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="font-bold text-[#0A0060]">Visa Assistance</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div><label className="text-[11px] font-bold text-slate-600 block mb-1">Destination / visa type</label><input value={visaType} onChange={(e) => setVisaType(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white" /></div>
                  <div><label className="text-[11px] font-bold text-slate-600 block mb-1">Passport nationality</label><input value={passportNationality} onChange={(e) => setPassportNationality(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white" /></div>
                  <div><label className="text-[11px] font-bold text-slate-600 block mb-1">Stage / travel date</label><input value={visaStage} onChange={(e) => setVisaStage(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white" /></div>
                </div>
              </div>
            )}
            {hasSrv("transfer") && (
              <div><label className="font-bold text-slate-600 block mb-1">Transfer route / pickup / car hire needs</label><input value={transferNeeds} onChange={(e) => setTransferNeeds(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
            )}
            {hasSrv("insurance") && (
              <div><label className="font-bold text-slate-600 block mb-1">Travel insurance destination / coverage</label><input value={insuranceNeeds} onChange={(e) => setInsuranceNeeds(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
            )}
            {hasSrv("esim") && (
              <div><label className="font-bold text-slate-600 block mb-1">eSIM destination / duration / data needs</label><input value={esimNeeds} onChange={(e) => setEsimNeeds(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
            )}
            <div><label className="font-bold text-slate-600 block mb-1">Other service requirements / itinerary notes</label><textarea rows={2} value={otherNeeds} onChange={(e) => setOtherNeeds(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3">
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 font-semibold">
              Staff Only (Page 3) — Never emailed to the customer.
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-slate-600 block mb-1">Enquiry source</label>
                <select value={source} onChange={(e) => setSource(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
                  <option value="WHATSAPP">WhatsApp</option>
                  <option value="PHONE_CALL">Phone call</option>
                  <option value="WALK_IN">Walk-in</option>
                  <option value="SOCIAL_MEDIA">Social media / referral</option>
                  <option value="WEBSITE_FORM">Website / OTA</option>
                  <option value="MANUAL_ADMIN">Email / Other</option>
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-600 block mb-1">Assigned officer</label>
                <select value={assignedAgent} onChange={(e) => setAssignedAgent(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
                  <option value="">Unassigned</option>
                  {staffOptions.map((st) => (
                    <option key={st.id} value={st.name}>{st.name} ({st.email})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-600 block mb-1">Priority</label>
                <select value={priority} onChange={(e) => setPriority(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-600 block mb-1">Budget confirmed?</label>
                <select value={budgetConfirmed} onChange={(e) => setBudgetConfirmed(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
                  <option value="Pending">Pending</option>
                  <option value="Yes">Yes</option>
                  <option value="No">No</option>
                </select>
              </div>
              <div><label className="font-bold text-slate-600 block mb-1">Decision timeline</label><input value={decisionTimeline} onChange={(e) => setDecisionTimeline(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
              <div><label className="font-bold text-slate-600 block mb-1">Next follow-up date &amp; time</label><input type="datetime-local" value={nextFollowup} onChange={(e) => setNextFollowup(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
              <div><label className="font-bold text-slate-600 block mb-1">Follow-up channel</label><input value={followupChannel} onChange={(e) => setFollowupChannel(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
            </div>
            <div><label className="font-bold text-slate-600 block mb-1">Missing info / documents to confirm</label><textarea rows={2} value={missingInfo} onChange={(e) => setMissingInfo(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
            <div><label className="font-bold text-slate-600 block mb-1">Recommended next action / supplier checks</label><textarea rows={2} value={nextAction} onChange={(e) => setNextAction(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
          </div>
        )}

        <div className="flex items-center justify-between pt-3 border-t border-slate-100">
          <div className="flex gap-2">
            {step > 1 && <button type="button" onClick={() => setStep(step - 1)} className="px-4 py-2 border border-slate-200 rounded-xl font-bold cursor-pointer">Previous</button>}
            {step < 3 && <button type="button" onClick={() => setStep(step + 1)} className="px-4 py-2 bg-slate-900 text-white rounded-xl font-bold cursor-pointer">Next Step</button>}
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2 border border-slate-200 rounded-xl font-bold">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 bg-[#0A0060] text-white rounded-xl font-bold disabled:opacity-60 cursor-pointer">
              {saving ? "Saving..." : editingLead ? "Update Enquiry" : "Save Enquiry"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

export function QuotationWizardModal({
  open,
  lead,
  editingQuote,
  onClose,
  onSaved,
  notify,
}: {
  open: boolean;
  lead: any | null;
  editingQuote: any | null;
  onClose: () => void;
  onSaved: () => void;
  notify: (t: "success" | "error", m: string) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [currency, setCurrency] = useState("GHS");
  const [validUntil, setValidUntil] = useState("");
  const [consultantName, setConsultantName] = useState("");
  const [summary, setSummary] = useState("");
  const [included, setIncluded] = useState("");
  const [excluded, setExcluded] = useState("");
  const [taxTotal, setTaxTotal] = useState("0");
  const [discountAmount, setDiscountAmount] = useState("0");
  const [depositRequired, setDepositRequired] = useState("0");
  const [dueDates, setDueDates] = useState("");
  const [specificConditions, setSpecificConditions] = useState("");
  const [items, setItems] = useState<Array<{ itemType: string; description: string; quantity: number; unitPrice: string }>>([
    { itemType: "FLIGHT", description: "", quantity: 1, unitPrice: "" },
  ]);

  const verifiedPaymentText = useMemo(() => getVerifiedPaymentText(), []);

  useEffect(() => {
    if (!open) return;
    if (editingQuote) {
      setCurrency(editingQuote.currency || "GHS");
      setValidUntil(editingQuote.valid_until ? String(editingQuote.valid_until).slice(0, 10) : "");
      setConsultantName(editingQuote.consultant_name || "");
      const itin = editingQuote.proposed_itinerary || {};
      setSummary(itin.summary || editingQuote.notes || "");
      setIncluded(itin.included || "");
      setExcluded(itin.excluded || "");
      setTaxTotal(String(editingQuote.tax_total ?? 0));
      setDiscountAmount(String(editingQuote.discount_amount ?? 0));
      setDepositRequired(String(editingQuote.deposit_required ?? 0));
      setDueDates(editingQuote.due_dates || "");
      setSpecificConditions(editingQuote.specific_conditions || "");
      setItems(
        Array.isArray(editingQuote.items) && editingQuote.items.length > 0
          ? editingQuote.items.map((it: any) => ({
              itemType: it.item_type || "FLIGHT",
              description: it.description || "",
              quantity: Number(it.quantity) || 1,
              unitPrice: String(it.unit_price ?? 0),
            }))
          : [{ itemType: "FLIGHT", description: "", quantity: 1, unitPrice: "" }],
      );
    } else if (lead) {
      setCurrency(lead.currency || "GHS");
      setValidUntil("");
      setConsultantName(lead.assigned_agent || "");
      setSummary(lead.notes || "");
      setIncluded("");
      setExcluded("");
      setTaxTotal("0");
      setDiscountAmount("0");
      setDepositRequired("0");
      setDueDates("");
      setSpecificConditions("");
      setItems([
        {
          itemType: "FLIGHT",
          description: lead.destination ? `${lead.interest || "Travel"} — ${lead.destination}` : "",
          quantity: 1,
          unitPrice: lead.estimated_value ? String(lead.estimated_value) : "",
        },
      ]);
    }
  }, [open, editingQuote, lead]);

  if (!open || (!lead && !editingQuote)) return null;

  const subtotal = items.reduce((s, it) => s + (Math.max(1, Number(it.quantity) || 1) * (Number(it.unitPrice) || 0)), 0);
  const totalPayable = Math.max(0, subtotal + (Number(taxTotal) || 0) - (Number(discountAmount) || 0));
  const balancePayable = Math.max(0, totalPayable - Math.min(totalPayable, Number(depositRequired) || 0));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        currency,
        validUntil: validUntil || undefined,
        consultantName,
        taxTotal: Number(taxTotal) || 0,
        discountAmount: Number(discountAmount) || 0,
        depositRequired: Number(depositRequired) || 0,
        paymentInstructions: verifiedPaymentText,
        dueDates,
        specificConditions,
        proposedItinerary: { summary, included, excluded },
        items: items.map((it) => ({
          itemType: it.itemType,
          description: it.description,
          quantity: Math.max(1, Number(it.quantity) || 1),
          unitPrice: Number(it.unitPrice) || 0,
        })),
      };
      if (editingQuote) {
        await adminApi.patch(`/crm/quotations/${editingQuote.id}`, payload);
        notify("success", `Quotation ${editingQuote.quote_number} updated.`);
      } else {
        await adminApi.post(`/crm/enquiries/${lead.id}/quotations`, payload);
        notify("success", "Quotation created.");
      }
      onClose();
      onSaved();
    } catch (err: any) {
      notify("error", err?.message || "Failed to save quotation.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-3 sm:p-4">
      <form onSubmit={submit} className="bg-white rounded-3xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 space-y-4 text-xs">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="font-bold text-base text-[#0A0060]">
            {editingQuote ? `Edit Quotation: ${editingQuote.quote_number}` : `Create Quotation: ${lead?.contact_name || ""}`}
          </h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100"><X className="size-4" /></button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div><label className="font-bold text-slate-600 block mb-1">Currency</label><select value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"><option>GHS</option><option>USD</option><option>GBP</option><option>EUR</option></select></div>
          <div><label className="font-bold text-slate-600 block mb-1">Valid until</label><input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
          <div><label className="font-bold text-slate-600 block mb-1">Travel consultant</label><input value={consultantName} onChange={(e) => setConsultantName(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
        </div>

        <div><label className="font-bold text-slate-600 block mb-1">Proposed itinerary / routing summary</label><textarea rows={2} value={summary} onChange={(e) => setSummary(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label className="font-bold text-slate-600 block mb-1">Included services</label><textarea rows={2} value={included} onChange={(e) => setIncluded(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
          <div><label className="font-bold text-slate-600 block mb-1">Excluded services</label><textarea rows={2} value={excluded} onChange={(e) => setExcluded(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-700">Itemised Quotation Lines</span>
            <button type="button" onClick={() => setItems([...items, { itemType: "FLIGHT", description: "", quantity: 1, unitPrice: "" }])} className="px-2.5 py-1 bg-slate-900 text-white rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer"><Plus className="size-3" /> Add line</button>
          </div>
          {items.map((it, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-center p-2 rounded-xl bg-slate-50 border border-slate-200">
              <select value={it.itemType} onChange={(e) => setItems(items.map((x, i) => (i === idx ? { ...x, itemType: e.target.value } : x)))} className="col-span-3 px-2 py-1.5 border border-slate-200 rounded-lg bg-white">
                <option value="FLIGHT">Flight</option><option value="HOTEL">Hotel</option><option value="TOUR">Tour</option><option value="VISA">Visa</option><option value="OTHER">Other</option>
              </select>
              <input required value={it.description} onChange={(e) => setItems(items.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)))} placeholder="Service description" className="col-span-4 px-2 py-1.5 border border-slate-200 rounded-lg bg-white" />
              <input required type="number" min="1" value={it.quantity} onChange={(e) => setItems(items.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) || 1 } : x)))} className="col-span-2 px-2 py-1.5 border border-slate-200 rounded-lg bg-white" />
              <input required type="number" step="0.01" min="0" value={it.unitPrice} onChange={(e) => setItems(items.map((x, i) => (i === idx ? { ...x, unitPrice: e.target.value } : x)))} placeholder="Unit price" className="col-span-2 px-2 py-1.5 border border-slate-200 rounded-lg bg-white" />
              {items.length > 1 && <button type="button" onClick={() => setItems(items.filter((_, i) => i !== idx))} className="col-span-1 text-rose-500 flex justify-center cursor-pointer"><Trash2 className="size-3.5" /></button>}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div><label className="font-bold text-slate-600 block mb-1">Taxes / fees</label><input type="number" step="0.01" min="0" value={taxTotal} onChange={(e) => setTaxTotal(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
          <div><label className="font-bold text-slate-600 block mb-1">Discount</label><input type="number" step="0.01" min="0" value={discountAmount} onChange={(e) => setDiscountAmount(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
          <div><label className="font-bold text-slate-600 block mb-1">Deposit required</label><input type="number" step="0.01" min="0" value={depositRequired} onChange={(e) => setDepositRequired(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
          <div><label className="font-bold text-slate-600 block mb-1">Deposit/balance due</label><input value={dueDates} onChange={(e) => setDueDates(e.target.value)} placeholder="e.g. Within 48 hrs" className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>
        </div>

        <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 flex flex-wrap justify-between gap-2 font-bold text-[#0A0060]">
          <span>Subtotal: {currency} {subtotal.toFixed(2)}</span>
          <span>TOTAL PAYABLE: {currency} {totalPayable.toFixed(2)}</span>
          <span>Balance: {currency} {balancePayable.toFixed(2)}</span>
        </div>

        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
          <div className="font-bold text-slate-700 mb-0.5">Verified Company Payment Details (Read-Only)</div>
          <div className="text-slate-600">{verifiedPaymentText}</div>
        </div>

        <div><label className="font-bold text-slate-600 block mb-1">Specific fare rules / agreed conditions</label><input value={specificConditions} onChange={(e) => setSpecificConditions(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" /></div>

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <button type="button" onClick={onClose} className="px-4 py-2 border border-slate-200 rounded-xl font-bold">Cancel</button>
          <button type="submit" disabled={saving} className="px-4 py-2 bg-[#0A0060] text-white rounded-xl font-bold disabled:opacity-60 cursor-pointer">
            {saving ? "Saving..." : editingQuote ? "Update Quotation" : "Create Quotation"}
          </button>
        </div>
      </form>
    </div>
  );
}
