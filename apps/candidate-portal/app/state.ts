export function canStartAssessment(hasAccessToken: boolean, isLoading: boolean): boolean {
  return hasAccessToken && !isLoading;
}
