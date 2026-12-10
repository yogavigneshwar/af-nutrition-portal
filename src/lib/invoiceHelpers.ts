import { Invoice } from '../types';

export interface GroupedInvoiceItem {
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
  isQuota: boolean;
  assignedPersonName?: string;
  memberCustomerId?: string;
}

export interface InvoiceMemberGroup {
  memberName: string;
  memberCustomerId?: string;
  items: GroupedInvoiceItem[];
  memberSubtotal: number;
  totalQty: number;
}

/**
 * Extracts a clean member name & stripped item description from an invoice item.
 * Handles both explicit `assignedPersonName` and legacy `[Name] Product` descriptions.
 */
function parseItemPerson(
  rawDesc: string,
  assignedPersonName?: string,
  fallbackName?: string
): { personName: string; cleanDesc: string } {
  const trimmedDesc = (rawDesc || 'Item').trim();
  const bracketMatch = trimmedDesc.match(/^\[([^\]]+)\]\s*(.+)$/);

  if (assignedPersonName && assignedPersonName.trim()) {
    const cleanDesc = bracketMatch ? bracketMatch[2].trim() : trimmedDesc;
    return { personName: assignedPersonName.trim(), cleanDesc };
  }

  if (bracketMatch) {
    return { personName: bracketMatch[1].trim(), cleanDesc: bracketMatch[2].trim() };
  }

  return { personName: (fallbackName || 'Member').trim(), cleanDesc: trimmedDesc };
}

/**
 * Returns all unique member names involved in this invoice in order of appearance,
 * combining item assignments and `invoice.customerName` (comma-separated).
 */
export function getAllInvoiceMemberNames(invoice: Invoice): string[] {
  const names: string[] = [];
  const seen = new Set<string>();

  const pushName = (n?: string) => {
    const clean = (n || '').trim();
    if (!clean || clean === 'Group Order') return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      names.push(clean);
    }
  };

  // Prefer item-level assigned names first so order matches line items
  (invoice.items || []).forEach(item => {
    const { personName } = parseItemPerson(item.description, item.assignedPersonName, '');
    if (personName) pushName(personName);
  });

  // Also include any names stored in invoice.customerName (comma separated)
  if (invoice.customerName) {
    invoice.customerName.split(',').forEach(part => pushName(part));
  }

  if (names.length === 0 && invoice.customerName) {
    names.push(invoice.customerName);
  }

  return names;
}

/**
 * Groups invoice items by member/guest so each person's shakes and add-ons
 * appear together with their individual rates and per-member subtotal.
 */
export function groupInvoiceItemsByMember(invoice: Invoice): {
  groups: InvoiceMemberGroup[];
  isMultiMember: boolean;
  hasExplicitMemberTags: boolean;
  allMemberNames: string[];
} {
  const items = invoice.items || [];
  const fallbackPrimary = (invoice.customerName || 'Customer').split(',')[0].trim() || 'Customer';

  const groupMap = new Map<string, InvoiceMemberGroup>();
  let hasExplicitMemberTags = false;

  items.forEach(item => {
    if (item.assignedPersonName || /^\[[^\]]+\]\s*/.test(item.description || '')) {
      hasExplicitMemberTags = true;
    }

    const { personName, cleanDesc } = parseItemPerson(
      item.description,
      item.assignedPersonName,
      fallbackPrimary
    );
    const key = personName.toLowerCase();
    const isQuota = (item.unitPrice || 0) === 0 || (item.total || 0) === 0;

    if (!groupMap.has(key)) {
      groupMap.set(key, {
        memberName: personName,
        memberCustomerId: item.memberCustomerId,
        items: [],
        memberSubtotal: 0,
        totalQty: 0,
      });
    }

    const grp = groupMap.get(key)!;
    if (!grp.memberCustomerId && item.memberCustomerId) {
      grp.memberCustomerId = item.memberCustomerId;
    }

    const itemTotal = item.total || 0;
    const itemQty = item.quantity || 1;
    grp.items.push({
      description: cleanDesc,
      quantity: itemQty,
      unitPrice: item.unitPrice || 0,
      total: itemTotal,
      isQuota,
      assignedPersonName: personName,
      memberCustomerId: item.memberCustomerId,
    });
    grp.memberSubtotal += itemTotal;
    grp.totalQty += itemQty;
  });

  const groups = Array.from(groupMap.values());
  const allMemberNames = getAllInvoiceMemberNames(invoice);
  const isMultiMember = groups.length > 1 || allMemberNames.length > 1;

  return {
    groups,
    isMultiMember,
    hasExplicitMemberTags,
    allMemberNames,
  };
}
