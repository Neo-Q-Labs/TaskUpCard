/* Stand-in: TVA groups a bulk action's mail; Keystone sends no mail. */
export const asBurst = (fn) => fn();
export const currentBurst = () => null;
