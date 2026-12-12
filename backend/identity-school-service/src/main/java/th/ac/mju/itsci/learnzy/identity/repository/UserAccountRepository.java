package th.ac.mju.itsci.learnzy.identity.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import th.ac.mju.itsci.learnzy.common.Role;
import th.ac.mju.itsci.learnzy.identity.entity.UserAccount;

import java.util.List;
import java.util.Optional;

public interface UserAccountRepository extends JpaRepository<UserAccount, Long> {
    Optional<UserAccount> findByUsernameIgnoreCase(String username);
    Optional<UserAccount> findByEmailIgnoreCase(String email);
    Optional<UserAccount> findBySchoolIdAndStudentCodeIgnoreCase(Long schoolId, String studentCode);
    Optional<UserAccount> findByIdAndSchoolId(Long id, Long schoolId);
    List<UserAccount> findBySchoolIdOrderByRoleAscDisplayNameAsc(Long schoolId);
    List<UserAccount> findBySchoolIdAndRoleOrderByStudentCodeAscDisplayNameAsc(Long schoolId, Role role);
    List<UserAccount> findBySchoolIdAndRoleOrderByCreatedAtDescIdDesc(Long schoolId, Role role);
    long countByRole(Role role);
    long countBySchoolIdAndRole(Long schoolId, Role role);
    boolean existsByUsernameIgnoreCase(String username);
    boolean existsByEmailIgnoreCase(String email);
}
