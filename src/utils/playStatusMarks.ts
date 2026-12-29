export interface PlayStatusMarks {
  result: string;
  solo: boolean;
  coop: boolean;
}

export function playStatusMarks(input: {
  myResult: string;
  participantCount: number;
  genres?: readonly string[] | unknown;
  isTeamPlay?: boolean;
}): PlayStatusMarks {
  const genres = Array.isArray(input.genres)
    ? input.genres.filter((item): item is string => typeof item === 'string')
    : [];
  return {
    result: input.myResult,
    solo: input.participantCount <= 1,
    coop: Boolean(input.isTeamPlay) || genres.includes('협력')
  };
}
