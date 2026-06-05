export const PortalRoutes = {
  asyncPortalUrl: "/portal/v2",
  portalGenerationStatusUrl: (id: String) => `/portal/v2/${id}/status`,
  portalGenerationTitanUrl: "/portal",
};

export const ValidateRoutes = {
  validateV2ViaFileUrl: "/validation/v2/validate-via-file",
};
