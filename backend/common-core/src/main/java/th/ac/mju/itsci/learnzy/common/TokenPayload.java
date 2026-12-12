package th.ac.mju.itsci.learnzy.common;

public record TokenPayload(
        Long userId,
        Long schoolId,
        String username,
        Role role,
        int tokenVersion,
        long exp
) {
}
