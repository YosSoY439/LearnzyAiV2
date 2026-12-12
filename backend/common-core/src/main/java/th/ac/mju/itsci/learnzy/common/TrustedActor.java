package th.ac.mju.itsci.learnzy.common;

public record TrustedActor(
        long userId,
        Long schoolId,
        Role role,
        String username,
        int tokenVersion
) {
    public boolean hasRole(Role... allowed) {
        if (role == null || allowed == null || allowed.length == 0) {
            return false;
        }
        for (Role candidate : allowed) {
            if (candidate == role) {
                return true;
            }
        }
        return false;
    }
}
