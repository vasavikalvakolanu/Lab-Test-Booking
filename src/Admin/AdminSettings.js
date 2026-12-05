import React, { useState } from "react";
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  setDoc,
  doc,
  arrayUnion
} from "firebase/firestore";
import { db } from "../firebase";

const getBookingFinancials = (b) => {
  const items = b.cartItems || b.tests || [];
  const itemsSum = items.reduce(
    (sum, t) => sum + Number(t.discountedPrice || t.price || 0),
    0
  );
  const catalogKitSum = items.reduce(
    (sum, t) => sum + Number(t.kitPrice || 0),
    0
  );

  const originalCost = Number(b.subtotal || itemsSum || b.total || 0);
  const discountAmt = Number(b.discount || 0);
  const deliveryFee = Number(b.deliveryFee || 0);
  const discountedPrice = Math.max(0, originalCost - discountAmt);

  const kitPrice =
    b.kitPrice !== undefined && b.kitPrice !== null
      ? Number(b.kitPrice)
      : catalogKitSum;

  const commissionableCost = Math.max(0, originalCost - kitPrice);

  return {
    originalCost,
    discountAmt,
    deliveryFee,
    discountedPrice,
    kitPrice,
    commissionableCost
  };
};

export function ReferralsTab({
  referrals,
  pastRecords,
  bookings,
  fetchData
}) {
  const [docForm, setDocForm] = useState({
    doctorName: "",
    specialty: "",
    phone: "",
    commission: 10
  });

  const [editingDocId, setEditingDocId] = useState(null);
  const [editDocData, setEditDocData] = useState({
    doctorName: "",
    specialty: "",
    phone: "",
    commission: 10
  });

  const [selectedMonth, setSelectedMonth] = useState("");
  const [includeActiveCases, setIncludeActiveCases] = useState(true);
  const [expandedDocId, setExpandedDocId] = useState(null);

  const [editingCaseId, setEditingCaseId] = useState(null);
  const [caseEditForm, setCaseEditForm] = useState({
    discount: 0,
    kitPrice: 0
  });

  const handleAddDoctor = async (e) => {
    e.preventDefault();
    if (!docForm.doctorName.trim()) {
      return alert("Doctor Name is required.");
    }

    await addDoc(collection(db, "referrals"), {
      doctorName: docForm.doctorName.trim(),
      specialty: docForm.specialty.trim() || "General Physician",
      phone: docForm.phone.trim() || "",
      commission: Number(docForm.commission || 0),
      createdAt: new Date().toISOString()
    });

    setDocForm({
      doctorName: "",
      specialty: "",
      phone: "",
      commission: 10
    });
    fetchData();
  };

  const saveDoctorEdit = async (id) => {
    if (!editDocData.doctorName.trim()) {
      return alert("Doctor Name cannot be empty.");
    }
    await updateDoc(doc(db, "referrals", id), {
      doctorName: editDocData.doctorName.trim(),
      specialty: editDocData.specialty.trim(),
      phone: editDocData.phone.trim(),
      commission: Number(editDocData.commission || 0)
    });
    setEditingDocId(null);
    fetchData();
  };

  const handleDeleteDoctor = async (r) => {
    if (!window.confirm(`Remove ${r.doctorName} from referrals list?`)) return;
    await deleteDoc(doc(db, "referrals", r.id));
    fetchData();
  };

  const handleSavePatientCaseAdjustments = async (booking) => {
    const { originalCost, deliveryFee } = getBookingFinancials(booking);
    const newDiscount = Math.min(
      originalCost,
      Math.max(0, Number(caseEditForm.discount || 0))
    );
    const newKitPrice = Math.max(0, Number(caseEditForm.kitPrice || 0));
    const discountedPrice = Math.max(0, originalCost - newDiscount);
    const newTotal = discountedPrice + deliveryFee;
    const totalPaid =
      Number(booking.cashPaid || 0) + Number(booking.upiPaid || 0);
    const newBalanceDue = Math.max(0, newTotal - totalPaid);

    await updateDoc(doc(db, "bookings", booking.id), {
      subtotal: originalCost,
      discount: newDiscount,
      kitPrice: newKitPrice,
      discountedTotal: discountedPrice,
      total: newTotal,
      balanceDue: newBalanceDue,
      history: arrayUnion({
        action: `Updated via Doctor Ledger (Original: ₹${originalCost}, Kit: ₹${newKitPrice}, Discount: ₹${newDiscount}, Comm. Base: ₹${Math.max(
          0,
          originalCost - newKitPrice
        )})`,
        by: "Admin",
        time: new Date().toISOString()
      })
    });

    setEditingCaseId(null);
    fetchData();
  };

  const sourceList =
    includeActiveCases && bookings && bookings.length > 0
      ? bookings
      : pastRecords || [];

  const filteredRecords = sourceList.filter((b) => {
    if (!selectedMonth) return true;
    return (b.date || "").startsWith(selectedMonth);
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
      <div className="lg:col-span-4 bg-white p-6 rounded-xl border shadow-sm self-start">
        <h3 className="font-bold text-slate-800 mb-4">Add Referring Doctor</h3>
        <form onSubmit={handleAddDoctor} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">
              DOCTOR NAME *
            </label>
            <input
              type="text"
              placeholder="e.g. Dr. K. Srinivas"
              value={docForm.doctorName}
              onChange={(e) =>
                setDocForm({ ...docForm, doctorName: e.target.value })
              }
              className="w-full p-2.5 border rounded-lg text-sm outline-none focus:border-slate-800"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">
              HOSPITAL / SPECIALTY
            </label>
            <input
              type="text"
              placeholder="e.g. MD General Medicine, City Clinic"
              value={docForm.specialty}
              onChange={(e) =>
                setDocForm({ ...docForm, specialty: e.target.value })
              }
              className="w-full p-2.5 border rounded-lg text-sm outline-none focus:border-slate-800"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                PHONE NUMBER
              </label>
              <input
                type="tel"
                placeholder="10-digit mobile"
                value={docForm.phone}
                onChange={(e) =>
                  setDocForm({ ...docForm, phone: e.target.value })
                }
                className="w-full p-2.5 border rounded-lg text-sm outline-none focus:border-slate-800"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                COMMISSION (%) *
              </label>
              <input
                type="number"
                min="0"
                max="100"
                value={docForm.commission}
                onChange={(e) =>
                  setDocForm({ ...docForm, commission: e.target.value })
                }
                className="w-full p-2.5 border rounded-lg text-sm font-bold outline-none focus:border-slate-800"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-2.5 bg-[#0f2d4a] hover:bg-slate-900 text-white font-bold rounded-lg text-sm transition shadow-sm"
          >
            + Save Doctor Profile
          </button>
        </form>
      </div>

      <div className="lg:col-span-8 space-y-4">
        <div className="bg-white p-4 rounded-xl border shadow-sm flex flex-wrap justify-between items-center gap-4">
          <div>
            <h3 className="font-bold text-slate-800 text-sm">
              Doctor Referral &amp; Commission Statement
            </h3>
            <p className="text-xs text-slate-500">
              Effective Commission:{" "}
              <b>((Original Cost &minus; Kit Price) &times; Commission %)</b>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {bookings && (
              <label className="flex items-center gap-1.5 text-xs font-bold text-slate-600 cursor-pointer bg-slate-50 px-2.5 py-1.5 rounded border">
                <input
                  type="checkbox"
                  checked={includeActiveCases}
                  onChange={(e) => setIncludeActiveCases(e.target.checked)}
                />
                Include In-Progress Walk-Ins
              </label>
            )}
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-500 uppercase">
                Month:
              </span>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="p-1.5 border rounded-lg text-xs font-bold text-slate-800 outline-none"
              />
              {selectedMonth && (
                <button
                  type="button"
                  onClick={() => setSelectedMonth("")}
                  className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-bold text-slate-600"
                >
                  All Time
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border shadow-sm overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b text-xs text-slate-600">
              <tr>
                <th className="p-4 font-bold">Doctor Details</th>
                <th className="p-4 font-bold">Cases</th>
                <th className="p-4 font-bold">Orig / Kit / Disc</th>
                <th className="p-4 font-bold">Comm. Base</th>
                <th className="p-4 font-bold">Effective Comm.</th>
                <th className="p-4 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(referrals || []).length === 0 ? (
                <tr>
                  <td colSpan="6" className="p-8 text-center text-slate-400">
                    No referring doctors added yet.
                  </td>
                </tr>
              ) : (
                (referrals || []).map((r) => {
                  const docCases = filteredRecords.filter(
                    (b) =>
                      b.doctorId === r.id || b.referralDoctorId === r.id
                  );

                  let totalOriginal = 0;
                  let totalKit = 0;
                  let totalDiscount = 0;
                  let totalCommissionBase = 0;

                  docCases.forEach((b) => {
                    const {
                      originalCost,
                      kitPrice,
                      discountAmt,
                      commissionableCost
                    } = getBookingFinancials(b);
                    totalOriginal += originalCost;
                    totalKit += kitPrice;
                    totalDiscount += discountAmt;
                    totalCommissionBase += commissionableCost;
                  });

                  const commRate = Number(r.commission || 0);
                  const commissionEarned = Math.round(
                    (totalCommissionBase * commRate) / 100
                  );

                  return (
                    <React.Fragment key={r.id}>
                      <tr className="hover:bg-slate-50">
                        {editingDocId === r.id ? (
                          <td colSpan="6" className="p-4 bg-blue-50/40">
                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 mb-2">
                              <input
                                type="text"
                                value={editDocData.doctorName}
                                onChange={(e) =>
                                  setEditDocData({
                                    ...editDocData,
                                    doctorName: e.target.value
                                  })
                                }
                                className="p-2 border rounded text-xs font-bold"
                                placeholder="Doctor Name"
                              />
                              <input
                                type="text"
                                value={editDocData.specialty}
                                onChange={(e) =>
                                  setEditDocData({
                                    ...editDocData,
                                    specialty: e.target.value
                                  })
                                }
                                className="p-2 border rounded text-xs"
                                placeholder="Specialty / Clinic"
                              />
                              <input
                                type="tel"
                                value={editDocData.phone}
                                onChange={(e) =>
                                  setEditDocData({
                                    ...editDocData,
                                    phone: e.target.value
                                  })
                                }
                                className="p-2 border rounded text-xs"
                                placeholder="Phone"
                              />
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  value={editDocData.commission}
                                  onChange={(e) =>
                                    setEditDocData({
                                      ...editDocData,
                                      commission: e.target.value
                                    })
                                  }
                                  className="w-16 p-2 border rounded text-xs font-bold"
                                />
                                <span className="text-xs font-bold">%</span>
                              </div>
                            </div>
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => saveDoctorEdit(r.id)}
                                className="bg-emerald-600 text-white px-3 py-1 rounded text-xs font-bold"
                              >
                                Save Changes
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingDocId(null)}
                                className="bg-slate-200 text-slate-700 px-3 py-1 rounded text-xs font-bold"
                              >
                                Cancel
                              </button>
                            </div>
                          </td>
                        ) : (
                          <>
                            <td className="p-4">
                              <span className="font-bold text-slate-800 block">
                                {r.doctorName}
                              </span>
                              <span className="text-xs text-slate-500">
                                {r.specialty || "General"} | Rate:{" "}
                                <b>{commRate}%</b>
                              </span>
                            </td>
                            <td className="p-4 font-bold text-slate-700">
                              {docCases.length}
                            </td>
                            <td className="p-4 text-xs">
                              <span className="text-slate-600 block">
                                Orig: <b>₹{totalOriginal}</b>
                              </span>
                              <span className="text-slate-600 block">
                                Kit: <b>₹{totalKit}</b>
                              </span>
                              {totalDiscount > 0 && (
                                <span className="text-amber-700 font-bold block">
                                  Disc: &minus;₹{totalDiscount}
                                </span>
                              )}
                            </td>
                            <td className="p-4 font-extrabold text-slate-900">
                              ₹{totalCommissionBase}
                            </td>
                            <td className="p-4 font-extrabold text-emerald-700 text-base">
                              ₹{commissionEarned}
                            </td>
                            <td className="p-4 text-right space-x-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedDocId(
                                    expandedDocId === r.id ? null : r.id
                                  )
                                }
                                className="px-2.5 py-1 rounded text-xs font-bold border bg-slate-50 text-slate-700 hover:bg-slate-100"
                              >
                                {expandedDocId === r.id
                                  ? "Hide Cases"
                                  : "View Cases"}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingDocId(r.id);
                                  setEditDocData({
                                    doctorName: r.doctorName || "",
                                    specialty: r.specialty || "",
                                    phone: r.phone || "",
                                    commission: r.commission || 0
                                  });
                                }}
                                className="px-2.5 py-1 rounded text-xs font-bold border bg-white text-blue-600 hover:bg-blue-50"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteDoctor(r)}
                                className="px-2.5 py-1 rounded text-xs font-bold border bg-white text-red-500 hover:bg-red-50"
                              >
                                ✕
                              </button>
                            </td>
                          </>
                        )}
                      </tr>

                      {expandedDocId === r.id && (
                        <tr className="bg-slate-50">
                          <td
                            colSpan="6"
                            className="p-4 border-l-4 border-emerald-600"
                          >
                            <div className="flex justify-between items-center mb-2">
                              <h4 className="text-xs font-bold text-slate-700 uppercase">
                                Referred Patients by {r.doctorName} (
                                {docCases.length})
                              </h4>
                              <span className="text-[11px] text-slate-500">
                                Click <b>Edit</b> to update Kit Price or
                                Discount on any patient
                              </span>
                            </div>

                            {docCases.length === 0 ? (
                              <p className="text-xs text-slate-400 italic">
                                No patient referrals found in this period.
                              </p>
                            ) : (
                              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                                {docCases.map((c) => {
                                  const {
                                    originalCost,
                                    kitPrice,
                                    discountAmt,
                                    discountedPrice,
                                    commissionableCost
                                  } = getBookingFinancials(c);
                                  const caseComm = Math.round(
                                    (commissionableCost * commRate) / 100
                                  );

                                  return (
                                    <div
                                      key={c.id}
                                      className="flex flex-wrap justify-between items-center gap-3 bg-white p-3 rounded-lg border text-xs shadow-sm"
                                    >
                                      <div>
                                        <div className="flex items-center gap-2">
                                          <span className="font-bold text-slate-800 text-sm">
                                            {c.name}
                                          </span>
                                          <span className="text-slate-500 font-mono bg-slate-100 px-1.5 py-0.5 rounded">
                                            {c.clinicalId ||
                                              c.bookingRef ||
                                              c.date}
                                          </span>
                                          <span className="text-slate-400">
                                            ({c.date})
                                          </span>
                                        </div>
                                        <span className="block text-[11px] text-slate-500 mt-0.5">
                                          Tests:{" "}
                                          {(c.cartItems || c.tests || [])
                                            .map((t) => t.name)
                                            .join(", ")}
                                        </span>
                                      </div>

                                      <div className="flex flex-wrap items-center gap-4">
                                        {editingCaseId === c.id ? (
                                          <div className="flex flex-wrap items-center gap-2 bg-amber-50 p-2 rounded border border-amber-300">
                                            <div>
                                              <span className="text-[10px] font-bold text-slate-700 block">
                                                Kit (₹)
                                              </span>
                                              <input
                                                type="number"
                                                min="0"
                                                value={caseEditForm.kitPrice}
                                                onChange={(e) =>
                                                  setCaseEditForm({
                                                    ...caseEditForm,
                                                    kitPrice: e.target.value
                                                  })
                                                }
                                                className="w-20 p-1 border rounded text-xs font-bold text-right bg-white"
                                              />
                                            </div>
                                            <div>
                                              <span className="text-[10px] font-bold text-amber-900 block">
                                                Discount (₹)
                                              </span>
                                              <input
                                                type="number"
                                                min="0"
                                                max={originalCost}
                                                value={caseEditForm.discount}
                                                onChange={(e) =>
                                                  setCaseEditForm({
                                                    ...caseEditForm,
                                                    discount: e.target.value
                                                  })
                                                }
                                                className="w-20 p-1 border rounded text-xs font-bold text-right bg-white"
                                              />
                                            </div>
                                            <div className="flex gap-1 pt-3">
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  handleSavePatientCaseAdjustments(
                                                    c
                                                  )
                                                }
                                                className="bg-emerald-600 text-white px-2.5 py-1 rounded text-[11px] font-bold"
                                              >
                                                Save
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setEditingCaseId(null)
                                                }
                                                className="bg-slate-200 text-slate-700 px-2 py-1 rounded text-[11px] font-bold"
                                              >
                                                ✕
                                              </button>
                                            </div>
                                          </div>
                                        ) : (
                                          <>
                                            <div className="text-right">
                                              <span className="text-slate-500 block">
                                                Orig: <b>₹{originalCost}</b> |
                                                Kit: <b>₹{kitPrice}</b>
                                                {discountAmt > 0 && (
                                                  <span className="text-amber-700 font-bold ml-1.5">
                                                    | Disc: &minus;₹
                                                    {discountAmt}
                                                  </span>
                                                )}
                                              </span>
                                              <span className="text-slate-900 font-extrabold">
                                                Comm. Base: ₹{commissionableCost}{" "}
                                                <span className="text-[11px] font-normal text-slate-500">
                                                  (Bill: ₹{discountedPrice})
                                                </span>
                                              </span>
                                            </div>

                                            <div className="text-right border-l pl-3">
                                              <span className="text-[10px] text-slate-400 uppercase block font-bold">
                                                Effective Comm. ({commRate}%)
                                              </span>
                                              <span className="text-emerald-700 font-extrabold text-sm">
                                                ₹{caseComm}
                                              </span>
                                            </div>

                                            <button
                                              type="button"
                                              onClick={() => {
                                                setEditingCaseId(c.id);
                                                setCaseEditForm({
                                                  discount: discountAmt,
                                                  kitPrice: kitPrice
                                                });
                                              }}
                                              className="px-2.5 py-1 rounded border bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100 font-bold text-[11px]"
                                            >
                                              Edit
                                            </button>
                                          </>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function CouponsTab({ coupons, fetchData }) {
  const [code, setCode] = useState("");
  const [discount, setDiscount] = useState("");

  const handleAddCoupon = async (e) => {
    e.preventDefault();
    if (!code.trim() || !discount) return;

    await addDoc(collection(db, "coupons"), {
      code: code.trim().toUpperCase(),
      discount: Number(discount),
      createdAt: new Date().toISOString()
    });

    setCode("");
    setDiscount("");
    fetchData();
  };

  const handleDeleteCoupon = async (id) => {
    if (!window.confirm("Delete this promo coupon?")) return;
    await deleteDoc(doc(db, "coupons", id));
    fetchData();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
      <div className="bg-white p-6 rounded-xl border shadow-sm self-start">
        <h3 className="font-bold text-slate-800 mb-4">Create Promo Coupon</h3>
        <form onSubmit={handleAddCoupon} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">
              COUPON CODE
            </label>
            <input
              type="text"
              placeholder="e.g. HEALTH20"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="w-full p-2.5 border rounded-lg text-sm uppercase font-bold outline-none"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">
              DISCOUNT PERCENTAGE (%)
            </label>
            <input
              type="number"
              min="1"
              max="90"
              placeholder="e.g. 15"
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
              className="w-full p-2.5 border rounded-lg text-sm outline-none"
              required
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 bg-[#0f2d4a] hover:bg-slate-900 text-white font-bold rounded-lg text-sm transition"
          >
            + Add Promo Code
          </button>
        </form>
      </div>

      <div className="lg:col-span-2 bg-white rounded-xl border shadow-sm overflow-hidden self-start">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b">
            <tr>
              <th className="p-4 font-bold text-slate-600">Promo Code</th>
              <th className="p-4 font-bold text-slate-600">Discount (%)</th>
              <th className="p-4 font-bold text-slate-600 text-right">
                Action
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {(coupons || []).length === 0 ? (
              <tr>
                <td colSpan="3" className="p-8 text-center text-slate-400">
                  No active promo coupons.
                </td>
              </tr>
            ) : (
              (coupons || []).map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="p-4 font-mono font-bold text-slate-800">
                    {c.code}
                  </td>
                  <td className="p-4 font-bold text-emerald-600">
                    {c.discount}% OFF
                  </td>
                  <td className="p-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleDeleteCoupon(c.id)}
                      className="text-red-500 hover:text-red-700 font-bold text-xs"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SettingsTab({ settings, setSettings }) {
  const [saving, setSaving] = useState(false);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...settings,
        homeVisitFee: Number(settings.homeVisitFee || 0),
        freeDeliveryThreshold: Number(settings.freeDeliveryThreshold || 999),
        maxDistance: Number(settings.maxDistance || 10)
      };
      await setDoc(doc(db, "settings", "general"), payload, { merge: true });
      setSettings(payload);
      alert("Logistics and Home Collection settings saved!");
    } catch (error) {
      console.error("Error saving settings:", error);
      alert("Failed to save settings.");
    }
    setSaving(false);
  };

  return (
    <div className="max-w-xl bg-white p-6 rounded-xl border shadow-sm">
      <h3 className="font-bold text-slate-800 mb-1">
        Home Sample Collection &amp; Logistics Settings
      </h3>
      <p className="text-xs text-slate-500 mb-6">
        These charges automatically sync with the Customer Booking Portal.
      </p>

      <form onSubmit={handleSaveSettings} className="space-y-4">
        <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border">
          <span className="text-sm font-bold text-slate-700">
            Enable Home Sample Collection
          </span>
          <input
            type="checkbox"
            checked={Boolean(settings.deliveryEnabled)}
            onChange={(e) =>
              setSettings({ ...settings, deliveryEnabled: e.target.checked })
            }
            className="w-4 h-4"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">
              HOME VISIT FEE (₹)
            </label>
            <input
              type="number"
              value={
                settings.homeVisitFee !== undefined
                  ? settings.homeVisitFee
                  : 100
              }
              onChange={(e) =>
                setSettings({ ...settings, homeVisitFee: e.target.value })
              }
              className="w-full p-2.5 border rounded-lg text-sm font-bold outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">
              FREE HOME VISIT ABOVE BILL (₹)
            </label>
            <input
              type="number"
              value={
                settings.freeDeliveryThreshold !== undefined
                  ? settings.freeDeliveryThreshold
                  : 999
              }
              onChange={(e) =>
                setSettings({
                  ...settings,
                  freeDeliveryThreshold: e.target.value
                })
              }
              className="w-full p-2.5 border rounded-lg text-sm font-bold outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-500 mb-1">
            MAX SERVICE RADIUS (KM)
          </label>
          <input
            type="number"
            value={settings.maxDistance || 10}
            onChange={(e) =>
              setSettings({ ...settings, maxDistance: e.target.value })
            }
            className="w-full p-2.5 border rounded-lg text-sm outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full py-2.5 bg-[#0f2d4a] hover:bg-slate-900 text-white font-bold rounded-lg text-sm transition"
        >
          {saving ? "Saving..." : "Save Logistics Settings"}
        </button>
      </form>
    </div>
  );
}
